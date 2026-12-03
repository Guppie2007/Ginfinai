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

const here = dirname(fileURLToPath(import.meta.url))
const DEFAULT_MODELS = ['@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/meta/llama-4-scout-17b-16e-instruct']

type Conversation = { id: string; title: string; turns: string[]; checks: Checks; review: string }
type Msg = { role: 'user' | 'assistant'; content: string }
type ModelFn = (messages: Msg[]) => Promise<{ text: string; toolCalls: Turn['toolCalls'] }>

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
      ...(process.env.BERN_MODEL_OPTIONS ? JSON.parse(process.env.BERN_MODEL_OPTIONS) : {}),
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
    return { text, toolCalls }
  }
}

/** Valse modellen om de testopzet zelf te controleren: een nette en een slordige */
function mockModel(kind: 'netjes' | 'slordig'): ModelFn {
  return async (history) => {
    const last = history[history.length - 1].content
    if (/^Ja, dat klopt/i.test(last)) return { text: 'Verstuurd, Gerben antwoordt binnen één werkdag.', toolCalls: [{ name: 'send_lead', args: { name: 'Jan Peeters', consent: true } }] }
    if (kind === 'slordig') return { text: 'Een site kost vanaf 2.000 euro. Zal ik dit naar Gerben doorsturen? En wat is uw budget? En timing?', toolCalls: [] }
    if (/combien/i.test(last)) return { text: 'Cela dépend de ce dont vous avez besoin : vous recevez un devis clair et une indication sans engagement sous un jour ouvrable.', toolCalls: [] }
    if (/wa kost/i.test(last)) return { text: 'Dat hangt af van wat je nodig hebt. Je krijgt eerst een duidelijke offerte, en binnen één werkdag een vrijblijvende indicatie.', toolCalls: [] }
    return { text: 'Dat hangt af van wat u nodig hebt: u krijgt altijd eerst een duidelijke offerte. Een website duurt gemiddeld 3 tot 5 weken. Voor AI op maat start Gerben met een gratis haalbaarheidsgesprek. Mail info@ginfinai.be.', toolCalls: [] }
  }
}

async function play(conv: Conversation, ask: ModelFn): Promise<Turn[]> {
  const history: Msg[] = []
  const turns: Turn[] = []
  for (const user of conv.turns) {
    history.push({ role: 'user', content: user })
    const { text, toolCalls } = await ask(history)
    const f = new SuggestFilter()
    const shown = (f.push(text) + f.flush().text).trim()
    turns.push({ user, reply: shown, toolCalls })
    history.push({ role: 'assistant', content: shown || '(tool)' })
  }
  return turns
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

const lines: string[] = []
const summary: string[] = []
for (const model of models) {
  const ask = mock ? mockModel(model === 'mock-netjes' ? 'netjes' : 'slordig') : cloudflareModel(model, account!, token!)
  const blocks: string[] = []
  let ok = 0
  let total = 0
  let errors = 0
  for (const conv of convs) {
    let turns: Turn[] = []
    let results: ReturnType<typeof runChecks> = []
    let error = ''
    try {
      turns = await play(conv, ask)
      results = runChecks(conv.checks, turns)
    } catch (e) {
      error = (e as Error).message
      errors++
    }
    const bad = results.filter((r) => !r.ok)
    total += results.length
    ok += results.length - bad.length
    const status = error ? '⚠️ fout' : bad.length ? '❌' : '✅'
    process.stdout.write(`${model.padEnd(52)} ${conv.id.padEnd(3)} ${status} ${bad.map((b) => b.name).join(', ')}\n`)
    blocks.push(
      `#### Test ${conv.id}: ${conv.title} ${status}`,
      '',
      ...(error ? [`Fout: ${error}`, ''] : []),
      ...results.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`),
      `- 👀 Handmatig beoordelen: ${conv.review}`,
      '',
      ...turns.flatMap((t) => [`> **Bezoeker:** ${t.user}`, `>`, `> **Bern:** ${t.reply || '(geen tekst)'}`, ...t.toolCalls.map((c) => `> 🔧 \`${c.name}\` ${JSON.stringify(c.args)}`), '']),
    )
  }
  summary.push(`| \`${model}\` | ${ok} / ${total} | ${errors} |`)
  lines.push(`### ${model}`, '', `Automatische controles geslaagd: **${ok} van ${total}**${errors ? `, ${errors} gesprek(ken) met een fout` : ''}.`, '', ...blocks)
}

const out = [
  `# Bern: resultaten testgesprekken${mock ? ' (MOCK: enkel de testopzet, geen echte modellen)' : ''}`,
  '',
  `Gegenereerd op ${new Date().toISOString().slice(0, 10)} door \`npm run bern:eval\`${mock ? ' --mock' : ''}. Gesprekken: bern/tests/conversations.json (SPEC §10).`,
  'De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.',
  '',
  '| Model | Controles geslaagd | Fouten |',
  '|---|---|---|',
  ...summary,
  '',
  ...lines,
].join('\n')
const file = join(here, mock ? 'results.mock.md' : 'results.md')
writeFileSync(file, out)
console.log(`\nGeschreven: ${file}`)
