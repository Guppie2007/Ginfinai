/**
 * Bern-evaluatie: speelt de testgesprekken uit docs/bern/SPEC.md §10 (bern/tests/conversations.json) na op
 * één of meer Workers AI-modellen, met dezelfde systeemprompt en tools als de Worker, voert de automatische
 * controles uit (tests/checks.ts) en schrijft het resultaat naar bern/tests/results.md.
 *
 *   npm run bern:eval                       echte modellen via de Cloudflare API (vereist CF_ACCOUNT_ID en CF_API_TOKEN)
 *   npm run bern:eval -- --models=@cf/a,@cf/b --only=3,11
 *   npm run bern:eval -- --mock             geen netwerk: valse modellen, enkel om de testopzet te controleren
 *                                           (schrijft results.mock.md en NIET results.md)
 *
 * CF_API_TOKEN heeft de machtiging "Workers AI: Read" nodig (sjabloon "Workers AI"). Elk gesprek kost enkele
 * duizenden tokens; het volledige pakket per model is ruim binnen de gratis dagelijkse hoeveelheid neuronen.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KNOWLEDGE } from '../src/knowledge.generated.ts'
import { buildSystemPrompt } from '../src/prompt.ts'
import { fromObject, SuggestFilter } from '../src/stream.ts'
import { TOOLS } from '../src/tools.ts'
import { runChecks, type Checks, type Turn } from './checks.ts'
import { MODEL_OPTIONS } from './model-options.ts'
import { mockReply } from './mock-model.ts'

const here = dirname(fileURLToPath(import.meta.url))
/** Volgorde van de standaardmeting: bij een beperkt gratis budget komen de eerste het zekerst aan bod */
const DEFAULT_MODELS = [
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/openai/gpt-oss-120b',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
]

type Conversation = { id: string; title: string; turns: string[]; checks: Checks; review: string }
type Msg = { role: 'user' | 'assistant'; content: string }
type Usage = { inTok: number; outTok: number }
type ModelFn = (messages: Msg[]) => Promise<{ text: string; toolCalls: Turn['toolCalls']; usage?: Usage }>

/** Prijs in USD per miljoen tokens (invoer / uitvoer), uit de Cloudflare-documentatie en de modellen-API, 4 december 2026 */
const PRICE: Record<string, [number, number]> = {
  'mock-netjes': [0.351, 0.555],
  'mock-slordig': [0.351, 0.555],
  '@cf/mistralai/mistral-small-3.1-24b-instruct': [0.351, 0.555],
  '@cf/google/gemma-4-26b-a4b-it': [0.1, 0.3],
  '@cf/meta/llama-4-scout-17b-16e-instruct': [0.27, 0.85],
  '@cf/openai/gpt-oss-120b': [0.35, 0.75],
  '@cf/openai/gpt-oss-20b': [0.2, 0.3],
  '@cf/zai-org/glm-4.7-flash': [0.0605, 0.4],
}
/** 1.000 neuronen = $0,011 (Workers Paid) */
const USD_PER_NEURON = 0.011 / 1000
const neurons = (model: string, u: Usage) => {
  const p = PRICE[model]
  return p ? (u.inTok * p[0] + u.outTok * p[1]) / 1e6 / USD_PER_NEURON : NaN
}

const arg = (name: string) => process.argv.find((a: string) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const flag = (name: string) => process.argv.includes(`--${name}`)

/** Echt model via de Cloudflare REST API (niet gestreamd; het antwoord heeft dezelfde vorm als in de Worker) */
function cloudflareModel(model: string, account: string, token: string): ModelFn {
  return async (history) => {
    const body = {
      messages: [{ role: 'system', content: buildSystemPrompt(KNOWLEDGE) }, ...history],
      tools: TOOLS,
      max_tokens: 500,
      temperature: 0.5,
      ...(MODEL_OPTIONS[model] ?? {}),
    }
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const j = (await r.json()) as { success?: boolean; result?: unknown; errors?: { message: string }[] }
    if (!r.ok || j.success === false) throw new Error(`${model}: ${r.status} ${j.errors?.map((e) => e.message).join('; ') ?? ''}`)
    let text = ''
    const toolCalls: Turn['toolCalls'] = []
    for (const ev of fromObject(j.result)) {
      if ('text' in ev) text += ev.text
      else toolCalls.push(...ev.toolCalls)
    }
    const u = (j.result as { usage?: { prompt_tokens?: number; completion_tokens?: number } } | undefined)?.usage
    return { text, toolCalls, usage: { inTok: u?.prompt_tokens ?? 0, outTok: u?.completion_tokens ?? 0 } }
  }
}

/** Valse modellen om de testopzet zelf te controleren (zie mock-model.ts) */
function mockModel(kind: 'netjes' | 'slordig'): ModelFn {
  // nepverbruik (±3.300 tokens in per beurt), zodat de budgetbewaking ook zonder netwerk te testen is
  return async (history) => ({ ...mockReply(kind, history), usage: { inTok: 3300, outTok: 80 } })
}

async function play(conv: Conversation, ask: ModelFn): Promise<{ turns: Turn[]; usage: Usage }> {
  const history: Msg[] = []
  const turns: Turn[] = []
  const usage: Usage = { inTok: 0, outTok: 0 }
  for (const user of conv.turns) {
    history.push({ role: 'user', content: user })
    const { text, toolCalls, usage: u } = await ask(history)
    if (u) {
      usage.inTok += u.inTok
      usage.outTok += u.outTok
    }
    const f = new SuggestFilter()
    const shown = (f.push(text) + f.flush().text).trim()
    turns.push({ user, reply: shown, toolCalls })
    history.push({ role: 'assistant', content: shown || '(tool)' })
  }
  return { turns, usage }
}

const mock = flag('mock')
const convs = (JSON.parse(readFileSync(join(here, 'conversations.json'), 'utf8')) as Conversation[]).filter((c) => !arg('only') || arg('only')!.split(',').includes(c.id))
const models = mock ? ['mock-netjes', 'mock-slordig'] : (arg('models') ?? process.env.BERN_EVAL_MODELS ?? DEFAULT_MODELS.join(',')).split(',').map((s: string) => s.trim()).filter(Boolean)

const account = process.env.CF_ACCOUNT_ID
const token = process.env.CF_API_TOKEN
if (!mock && (!account || !token)) {
  console.error('CF_ACCOUNT_ID en CF_API_TOKEN ontbreken. Zie bern/README.md ("Modellen testen"), of draai met --mock om enkel de testopzet te controleren.')
  process.exit(2)
}

const comparison = (() => {
  try {
    return readFileSync(join(here, 'comparison.md'), 'utf8').trim()
  } catch {
    return ''
  }
})()

/**
 * Neuronenbudget voor de hele run (standaard 9.000 van de 10.000 gratis per dag, UTC). De bewaking werkt op een schatting
 * uit het tokenverbruik en de prijs per model; vóór elk gesprek wordt gecontroleerd of er nog ruimte is, en een
 * 429 "daily free allocation" van Cloudflare stopt de run meteen. Wat niet meer paste, staat als "overgeslagen" in results.md.
 */
const BUDGET = Number(arg('budget') ?? 9000)
let spent = 0
let perTurnEstimate = 150
let turnsSeen = 0
let stopReason = ''
const skipped: string[] = []

const lines: string[] = []
const summary: string[] = []
for (const model of models) {
  if (stopReason) {
    skipped.push(`${model}: helemaal overgeslagen`)
    summary.push(`| \`${model}\` | overgeslagen | – | – | – |`)
    continue
  }
  const ask = mock ? mockModel(model === 'mock-netjes' ? 'netjes' : 'slordig') : cloudflareModel(model, account!, token!)
  const blocks: string[] = []
  let ok = 0
  let total = 0
  let errors = 0
  const totalUse: Usage = { inTok: 0, outTok: 0 }
  const perConv: number[] = []
  for (const conv of convs) {
    // Budgetbewaking: een gesprek van n beurten kost grofweg n × (verbruik per beurt) × 1,3 (de geschiedenis groeit mee)
    const estimate = conv.turns.length * perTurnEstimate * 1.3
    if (!stopReason && spent + estimate > BUDGET) stopReason = `budget van ${BUDGET} neuronen bereikt (${Math.round(spent)} verbruikt, volgend gesprek ≈ ${Math.round(estimate)})`
    if (stopReason) {
      skipped.push(`${model}: test ${conv.id}`)
      process.stdout.write(`${model.padEnd(52)} ${conv.id.padEnd(3)} ⏭️ overgeslagen\n`)
      blocks.push(`#### Test ${conv.id}: ${conv.title} ⏭️ overgeslagen`, '', `Niet uitgevoerd: ${stopReason}.`, '')
      continue
    }
    let turns: Turn[] = []
    let usage: Usage = { inTok: 0, outTok: 0 }
    let results: ReturnType<typeof runChecks> = []
    let error = ''
    try {
      ;({ turns, usage } = await play(conv, ask))
      totalUse.inTok += usage.inTok
      totalUse.outTok += usage.outTok
      const n = neurons(model, usage)
      perConv.push(n)
      if (!Number.isNaN(n)) {
        spent += n
        turnsSeen += conv.turns.length
        perTurnEstimate = spent / turnsSeen
      }
      results = runChecks(conv.checks, turns)
    } catch (e) {
      error = (e as Error).message
      errors++
      if (/daily free allocation|neurons|429/i.test(error)) stopReason = 'Cloudflare meldt dat de gratis dagelijkse hoeveelheid op is'
    }
    const bad = results.filter((r) => !r.ok)
    total += results.length
    ok += results.length - bad.length
    const status = error ? '⚠️ fout' : bad.length ? '❌' : '✅'
    process.stdout.write(`${model.padEnd(52)} ${conv.id.padEnd(3)} ${status} ${bad.map((b) => b.name).join(', ')}\n`)
    const nrn = neurons(model, usage)
    blocks.push(
      `#### Test ${conv.id}: ${conv.title} ${status}`,
      '',
      ...(usage.inTok ? [`Verbruik: ${usage.inTok} tokens in, ${usage.outTok} tokens uit${Number.isNaN(nrn) ? '' : ` ≈ ${Math.round(nrn)} neuronen`} (${conv.turns.length} beurt${conv.turns.length === 1 ? '' : 'en'}).`, ''] : []),
      ...(error ? [`Fout: ${error}`, ''] : []),
      ...results.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`),
      `- 👀 Handmatig beoordelen: ${conv.review}`,
      '',
      ...turns.flatMap((t) => [`> **Bezoeker:** ${t.user}`, `>`, `> **Bern:** ${t.reply || '(geen tekst)'}`, ...t.toolCalls.map((c) => `> 🔧 \`${c.name}\` ${JSON.stringify(c.args)}`), '']),
    )
  }
  const sum = perConv.filter((n) => !Number.isNaN(n)).reduce((a, b) => a + b, 0)
  const avg = perConv.length ? sum / perConv.length : NaN
  const usd = Number.isNaN(avg) ? NaN : avg * USD_PER_NEURON
  const avgTxt = Number.isNaN(avg) ? '–' : String(Math.round(avg))
  summary.push(`| \`${model}\` | ${ok} / ${total} | ${errors} | ${avgTxt} | ${Number.isNaN(usd) ? '–' : '$' + usd.toFixed(4)} |`)
  lines.push(`### ${model}`, '', `Automatische controles geslaagd: **${ok} van ${total}**${errors ? `, ${errors} gesprek(ken) met een fout` : ''}. Verbruik: gemiddeld **${avgTxt} neuronen per gesprek** (${totalUse.inTok} tokens in, ${totalUse.outTok} uit over ${perConv.length} gesprekken).`, '', ...blocks)
}

const out = [
  `# Bern: resultaten testgesprekken${mock ? ' (MOCK: enkel de testopzet, geen echte modellen)' : ''}`,
  '',
  `Gegenereerd op ${new Date().toISOString().slice(0, 10)} door \`npm run bern:eval\`${mock ? ' --mock' : ''}. Gesprekken: bern/tests/conversations.json (SPEC §10).`,
  'De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.',
  '',
  ...(!mock ? [`Neuronenbudget van deze run: ${BUDGET}; geschat verbruik: **${Math.round(spent)}**.${stopReason ? ` **Gestopt: ${stopReason}.** Niet uitgevoerd: ${skipped.length} onderdelen (zie "overgeslagen" hieronder). Vergelijk modellen dus alleen op de gesprekken die ze alle hebben gedraaid.` : ''}`, ''] : []),
  ...(comparison && !mock ? [comparison, ''] : []),
  '| Model | Controles geslaagd | Fouten | Neuronen per gesprek (gem.) | Kosten per gesprek (gem.) |',
  '|---|---|---|---|---|',
  ...summary,
  '',
  ...lines,
].join('\n')
const file = join(here, mock ? 'results.mock.md' : 'results.md')
writeFileSync(file, out)
console.log(`\nGeschreven: ${file}`)
