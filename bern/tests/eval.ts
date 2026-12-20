/**
 * Bern-evaluatie: speelt de testgesprekken uit docs/bern/SPEC.md §10 (bern/tests/conversations.json) na op
 * één of meer Workers AI-modellen, met dezelfde systeemprompt en tools als de Worker, voert de automatische
 * controles uit (tests/checks.ts) en schrijft het resultaat naar bern/tests/results.md (en de ruwe uitvoer naar results.raw.json,
 * zodat een run later opnieuw beoordeeld kan worden zonder neuronen: zie rescore.ts).
 *
 *   npm run bern:eval                       echte modellen via de Cloudflare API (vereist CF_ACCOUNT_ID en CF_API_TOKEN)
 *   npm run bern:eval -- --models=@cf/a,@cf/b --only=3,11 --budget=9000
 *   npm run bern:eval -- --proposal=bern/prompt-proposals/<voorstel>.json [--proposal-all]
 *                                           meet een promptvoorstel zonder src/prompt.ts te wijzigen (zie proposal.ts)
 *   npm run bern:eval -- --out=proef-v4.2     schrijft naar tests/proef-v4.2.md i.p.v. results.md
 *   npm run bern:eval -- --worker-rules    laat de antwoorden door de filters van de Worker lopen (bedragen, herhaalde slotzin)
 *   npm run bern:eval -- --mock            geen netwerk: valse modellen, enkel om de testopzet te controleren
 *                                           (schrijft results.mock.md en NIET results.md)
 *
 * CF_API_TOKEN heeft de machtiging "Workers AI: Read" nodig (sjabloon "Workers AI"), of gebruik het OAuth-token van wrangler.
 * Het neuronenbudget (standaard 9.000 van de 10.000 gratis per dag) wordt bewaakt: zie hieronder.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KNOWLEDGE, KNOWLEDGE_JE } from '../src/knowledge.generated.ts'
import { buildSystemPrompt } from '../src/prompt.ts'
import { withRegister } from '../src/register.ts'
import { fromObject, SuggestFilter, textToolCall } from '../src/stream.ts'
import { TOOLS } from '../src/tools.ts'
import { AmountGuard, replacementFor } from '../src/amounts.ts'
import { repeatedClosingRe } from '../src/closing.ts'
import { visitorRegister } from '../src/register.ts'
import type { Turn } from './checks.ts'
import { MODEL_OPTIONS } from './model-options.ts'
import { mockReply } from './mock-model.ts'
import { applyProposal, loadProposal } from './proposal.ts'
import { addToLedger, neuronsUsedToday, readLedger, roomNow, runBudget, usedAtStart as combineUsage } from './usage.ts'
import { clean, neurons, renderReport, type Conversation, type ConvRun, type ModelRun, type Usage } from './report.ts'

const here = dirname(fileURLToPath(import.meta.url))
/** Volgorde van de standaardmeting: bij een beperkt gratis budget komen de eerste het zekerst aan bod */
const DEFAULT_MODELS = [
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/openai/gpt-oss-120b',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
]

type Msg = { role: 'user' | 'assistant'; content: string }
type ModelFn = (messages: Msg[]) => Promise<{ text: string; toolCalls: Turn['toolCalls']; usage?: Usage }>

/** De systeeminstructie voor deze run: de echte, eventueel met een promptvoorstel eroverheen */
let SYSTEM_PROMPT = buildSystemPrompt(KNOWLEDGE)
let proposalNote = ''

let dropped = 0
let blockedAmounts = 0
const arg = (name: string) => process.argv.find((a: string) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const flag = (name: string) => process.argv.includes(`--${name}`)

/** Echt model via de Cloudflare REST API (niet gestreamd; het antwoord heeft dezelfde vorm als in de Worker) */
function cloudflareModel(model: string, account: string, token: string): ModelFn {
  return async (history) => {
    const body = {
      // withRegister: dezelfde regel over je/tu als in de Worker; het bedragenfilter wordt hier bewust NIET toegepast, zodat het harnas het ruwe modelgedrag meet
      messages: [{ role: 'system', content: withRegister(SYSTEM_PROMPT, history, { nl: KNOWLEDGE, je: KNOWLEDGE_JE }) }, ...history],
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

/** Valse modellen om de testopzet zelf te controleren (zie mock-model.ts), met nepverbruik voor de budgetbewaking */
const mockModel = (kind: 'netjes' | 'slordig'): ModelFn => async (history) => ({ ...mockReply(kind, history), usage: { inTok: 1200, outTok: 60 } })

/** Wat de site in de chat toont na een tooloproep: zo ziet het model het gesprek ook in de echte chat (components/BernChat.tsx) */
const SITE_NOTE: Record<string, string> = {
  prefill_contact_form: 'Het formulier staat klaar. Kijk het na en verstuur het zelf.',
  send_lead: 'Verstuurd. Gerben antwoordt binnen één werkdag.',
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
    // Zoals de Worker: een tooloproep die als JSON-tekst in het antwoord staat telt als tooloproep en wordt niet getoond
    const calls = [...toolCalls]
    let body = text
    if (body.trim().startsWith('{') || /^\(tool\)/i.test(body.trim())) {
      const tc = textToolCall(body)
      if (tc) {
        calls.push(tc)
        body = ''
      }
    }
    const f = new SuggestFilter()
    let visible = f.push(body) + f.flush().text
    if (flag('worker-rules')) {
      // Met --worker-rules loopt het antwoord door dezelfde filters als in de Worker (bedragen, herhaalde slotzin)
      const g = new AmountGuard(replacementFor(user, visitorRegister(history)), repeatedClosingRe(history))
      visible = g.push(visible) + g.flush()
      dropped += g.dropped
      blockedAmounts += g.blocked
    }
    const shown = clean(visible).trim()
    turns.push({ user, reply: shown, toolCalls: calls })
    // Geschiedenis zoals de browser ze doorgeeft: de tekst van Bern, aangevuld met de vaste melding van de site
    const notes = calls.map((c) => SITE_NOTE[c.name]).filter(Boolean)
    history.push({ role: 'assistant', content: [shown, ...notes].filter(Boolean).join('\n') || '…' })
  }
  return { turns, usage }
}

const mock = flag('mock')
if (flag('worker-rules')) proposalNote += ' WORKER-REGELS toegepast op de antwoorden (bedragenfilter en herhaalde slotzin, zoals in de Worker); zonder deze optie meet het harnas het ruwe modelgedrag.'
if (arg('proposal')) {
  const p = loadProposal(arg('proposal')!)
  const r = applyProposal(SYSTEM_PROMPT, p, flag('proposal-all'))
  SYSTEM_PROMPT = r.prompt
  proposalNote = `PROMPTVOORSTEL toegepast: ${p.name} (onderdelen: ${r.applied.join(', ')}). src/prompt.ts is ongewijzigd.`
  console.log(proposalNote)
}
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
/**
 * Twee grenzen. --budget: hoeveel deze run hoogstens mag verbruiken. --ceiling: plafond voor het TOTALE verbruik van het account vandaag
 * (standaard 9.000 van de 10.000 gratis neuronen, dus 10% marge). Het echte accountverbruik komt uit de analytics van Cloudflare (usage.ts):
 * andere tests of de live Bern tellen mee. Zijn de analytics niet bereikbaar, dan geldt een voorzichtige bovengrens van 4.000.
 */
const CEILING = Number(arg('ceiling') ?? 9000)
let usedAtStart: number | null = null
const TODAY = new Date().toISOString().slice(0, 10)
const LEDGER = join(here, '.usage-ledger.json')
let BUDGET = Number(arg('budget') ?? 9000)
let budgetNote = ''
if (!mock) {
  // De analytics plus wat dit harnas de laatste 45 minuten verbruikte: opeenvolgende runs tellen elkaar mee, ook als de analytics achterlopen
  const analytics = await neuronsUsedToday(account!, token!)
  const ledger = readLedger(LEDGER, TODAY)
  usedAtStart = combineUsage(analytics, ledger)
  const b = runBudget({ requested: BUDGET, ceiling: CEILING, used: usedAtStart })
  BUDGET = b.budget
  budgetNote = b.note
  console.log(`Budget: ${budgetNote}. Deze run mag hoogstens ${Math.round(BUDGET)} neuronen verbruiken.`)
}
let spent = 0
// Schatting per beurt, per MODEL (een Gemma-beurt kost ±36 neuronen, een Mistral-beurt ±120): eerst uit de prijs bij ±3.800 tokens invoer en ±150 uitvoer
// (de systeeminstructie met kennisblok en tools is ±3.200 tokens), na een paar beurten uit wat dit model echt verbruikte.
const initialPerTurn = (model: string) => {
  const n = neurons(model, { inTok: 3800, outTok: 150 })
  return Number.isNaN(n) ? 150 : n
}
let perTurnEstimate = 150
let modelSpent = 0
let modelTurns = 0
let stopReason = ''

const runs: ModelRun[] = []
for (const model of models) {
  const ask = mock ? mockModel(model === 'mock-netjes' ? 'netjes' : 'slordig') : cloudflareModel(model, account!, token!)
  const run: ModelRun = { model, convs: [] }
  perTurnEstimate = initialPerTurn(model)
  modelSpent = 0
  modelTurns = 0
  runs.push(run)
  for (const conv of convs) {
    // Een gesprek van n beurten kost grofweg n × (verbruik per beurt) × 1,5 (de geschiedenis groeit mee; voorzichtig geschat)
    const estimate = conv.turns.length * perTurnEstimate * 1.5
    if (!stopReason && spent + estimate > BUDGET) stopReason = `budget van ${Math.round(BUDGET)} neuronen bereikt (${Math.round(spent)} verbruikt, volgend gesprek ≈ ${Math.round(estimate)})`
    // Vóór elk gesprek: is er in het account, volgens de analytics en onze eigen telling, nog ruimte onder het plafond?
    if (!mock && !stopReason) {
      const room = roomNow({ ceiling: CEILING, usedAtStart, usedNow: await neuronsUsedToday(account!, token!), spent })
      if (room !== null && room < estimate) stopReason = `plafond van ${CEILING} neuronen voor het account bereikt (ruimte nog ${Math.round(room)}, volgend gesprek ≈ ${Math.round(estimate)})`
    }
    if (stopReason) {
      process.stdout.write(`${model.padEnd(52)} ${conv.id.padEnd(3)} ⏭️ overgeslagen\n`)
      run.convs.push({ id: conv.id, status: 'skipped', note: stopReason, turns: [], usage: { inTok: 0, outTok: 0 } })
      continue
    }
    const cr: ConvRun = { id: conv.id, status: 'ok', turns: [], usage: { inTok: 0, outTok: 0 } }
    try {
      const r = await play(conv, ask)
      cr.turns = r.turns
      cr.usage = r.usage
      const n = neurons(model, r.usage)
      if (!Number.isNaN(n)) {
        spent += n
        modelSpent += n
        modelTurns += conv.turns.length
        // Na drie beurten telt wat dit model echt verbruikt (met 10% marge), nooit minder dan de helft van de prijsschatting
        if (modelTurns >= 3) perTurnEstimate = Math.max((modelSpent / modelTurns) * 1.1, initialPerTurn(model) * 0.5)
      }
    } catch (e) {
      cr.status = 'error'
      cr.error = (e as Error).message
      if (/daily free allocation|neurons|429/i.test(cr.error)) stopReason = 'Cloudflare meldt dat de gratis dagelijkse hoeveelheid op is'
    }
    run.convs.push(cr)
    process.stdout.write(`${model.padEnd(52)} ${conv.id.padEnd(3)} ${cr.status === 'error' ? '⚠️ fout' : '✓ gespeeld'}\n`)
  }
}

if (!mock) addToLedger(LEDGER, TODAY, spent)
const meta = { mock, date: new Date().toISOString().slice(0, 10), budget: Math.round(BUDGET), spent, stopReason, proposal: proposalNote, workerRules: flag("worker-rules") ? { droppedClosings: dropped, blockedAmounts } : null, usedAtStart, ceiling: CEILING, budgetNote }
// --out=naam schrijft naar tests/naam.md (en .raw.json) zodat results.md niet overschreven wordt (bv. bij een proefmeting van een voorstel)
const base = mock ? 'results.mock' : (arg('out') ?? 'results').replace(/\.md$/, '')
writeFileSync(join(here, `${base}.raw.json`), JSON.stringify({ meta, runs }, null, 1))
writeFileSync(join(here, `${base}.md`), renderReport(runs, convs, meta, base === 'results' ? comparison : ''))
console.log(`\nGeschreven: ${join(here, `${base}.md`)}`)
