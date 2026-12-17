import { test } from 'node:test'
import assert from 'node:assert/strict'
import { modelChain, SHARED_FAILURE } from '../src/handler.ts'
import { handle } from '../src/handler.ts'
import { chatReq, ctx, fakeEnv, readEvents, sse, streamOf } from './helpers.ts'

const MAIN = '@cf/test/hoofd'
const RESERVE = '@cf/test/reserve'
const user = (content: string) => ({ role: 'user', content })
const ok = (text: string) => streamOf(sse({ response: text }, '[DONE]'), 9)

/** Env met een hoofd- en een reservemodel; `byModel` bepaalt per model wat het antwoordt of welke fout het geeft */
function setup(byModel: Record<string, () => unknown>, extra: Record<string, string | undefined> = {}) {
  const f = fakeEnv({ ai: (model) => (byModel[model] ?? (() => { throw new Error('onbekend model ' + model) }))() })
  f.env.BERN_MODEL = MAIN
  f.env.BERN_MODEL_OPTIONS = '{"chat_template_kwargs":{"enable_thinking":false}}'
  f.env.BERN_FALLBACK_MODEL = RESERVE
  f.env.BERN_FALLBACK_MODEL_OPTIONS = '{"reasoning":{"effort":"low"}}'
  Object.assign(f.env, extra)
  return f
}

async function chat(env: any, body: unknown = { messages: [user('Hoe lang duurt een website?')], convId: 'conv-fallback-01', turnstileToken: 't' }) {
  const c = ctx()
  const res = await handle(chatReq(body), env, c)
  const events = await readEvents(res)
  await c.settle()
  return { events, text: events.filter((e: any) => e.t === 'delta').map((e: any) => e.v).join('') }
}

test('modelChain: hoofdmodel, met reservemodel alleen als het ingesteld is en verschilt', () => {
  const base = { BERN_MODEL: MAIN } as any
  assert.deepEqual(modelChain(base).map((m) => m.model), [MAIN])
  assert.deepEqual(modelChain({ ...base, BERN_FALLBACK_MODEL: '  ' }).map((m) => m.model), [MAIN])
  assert.deepEqual(modelChain({ ...base, BERN_FALLBACK_MODEL: MAIN }).map((m) => m.model), [MAIN], 'hetzelfde model als reserve is zinloos')
  assert.deepEqual(modelChain({ ...base, BERN_FALLBACK_MODEL: RESERVE }).map((m) => m.model), [MAIN, RESERVE])
  assert.ok(modelChain({} as any)[0].model.startsWith('@cf/'), 'standaardmodel als er niets ingesteld is')
})

test('hoofdmodel werkt: het reservemodel wordt niet aangeroepen', async () => {
  const { env, aiCalls } = setup({ [MAIN]: () => ok('Een website duurt 3 tot 5 weken.'), [RESERVE]: () => ok('reserve') })
  const { text } = await chat(env)
  assert.equal(text, 'Een website duurt 3 tot 5 weken.')
  assert.deepEqual(aiCalls.map((c) => c.model), [MAIN])
})

test('hoofdmodel geeft een fout: het reservemodel antwoordt, met zijn eigen opties', async () => {
  const { env, aiCalls, logs } = setup({
    [MAIN]: () => { throw new Error('model tijdelijk niet beschikbaar') },
    [RESERVE]: () => ok('Antwoord van het reservemodel.'),
  })
  const { events, text } = await chat(env)
  assert.equal(text, 'Antwoord van het reservemodel.')
  assert.deepEqual(aiCalls.map((c) => c.model), [MAIN, RESERVE])
  assert.deepEqual(aiCalls[0].inputs.chat_template_kwargs, { enable_thinking: false })
  assert.equal(aiCalls[1].inputs.chat_template_kwargs, undefined, 'de opties van het hoofdmodel horen niet bij het reservemodel')
  assert.deepEqual(aiCalls[1].inputs.reasoning, { effort: 'low' })
  assert.ok(!events.some((e: any) => e.t === 'fallback' || e.t === 'error'))
  assert.equal(events.at(-1).t, 'done')
  assert.equal(JSON.parse([...logs.values()][0].value).model, RESERVE, 'de log noteert welk model antwoordde')
})

test('hoofdmodel geeft niets terug (leeg antwoord, bv. enkel denkwerk): het reservemodel antwoordt', async () => {
  const { env, aiCalls } = setup({ [MAIN]: () => streamOf(sse('[DONE]')), [RESERVE]: () => ok('Toch een antwoord.') })
  const { text } = await chat(env)
  assert.equal(text, 'Toch een antwoord.')
  assert.deepEqual(aiCalls.map((c) => c.model), [MAIN, RESERVE])
})

test('hoofdmodel faalt halverwege een JSON-tooloproep zonder tekst te tonen: het reservemodel probeert opnieuw', async () => {
  const broken = () => new ReadableStream<Uint8Array>({ pull() { throw new Error('verbinding verbroken') } })
  const { env, aiCalls } = setup({ [MAIN]: broken, [RESERVE]: () => ok('Gelukt.') })
  const { text } = await chat(env)
  assert.equal(text, 'Gelukt.')
  assert.equal(aiCalls.length, 2)
})

test('dagbudget op (geldt voor elk model): geen tweede poging, wel meteen de terugval op de vaste vragen', async () => {
  const msg = 'AiError: you have used up your daily free allocation of 10,000 neurons, please upgrade'
  const { env, aiCalls } = setup({ [MAIN]: () => { throw new Error(msg) }, [RESERVE]: () => ok('mag niet gebeuren') })
  const { events } = await chat(env)
  assert.deepEqual(events, [{ t: 'fallback' }])
  assert.deepEqual(aiCalls.map((c) => c.model), [MAIN])
  for (const m of [msg, '429 Too Many Requests', 'rate limit exceeded', 'quota reached']) assert.ok(SHARED_FAILURE.test(m), m)
  for (const m of ['model not found', 'internal error', '']) assert.ok(!SHARED_FAILURE.test(m), m)
})

test('beide modellen falen: de terugval op de vaste vragen, elk model hoogstens één keer aangeroepen', async () => {
  const { env, aiCalls } = setup({ [MAIN]: () => { throw new Error('storing A') }, [RESERVE]: () => { throw new Error('storing B') } })
  const { events } = await chat(env)
  assert.deepEqual(events, [{ t: 'fallback' }])
  assert.deepEqual(aiCalls.map((c) => c.model), [MAIN, RESERVE])
})

test('zonder reservemodel gedraagt Bern zich als voorheen: één poging, dan de terugval', async () => {
  const { env, aiCalls } = setup({ [MAIN]: () => { throw new Error('storing') } }, { BERN_FALLBACK_MODEL: undefined })
  const { events } = await chat(env)
  assert.deepEqual(events, [{ t: 'fallback' }])
  assert.equal(aiCalls.length, 1)
})

test('er is al tekst getoond en dan valt het model weg: geen nieuw model, het gesprek wordt afgebroken met "error"', async () => {
  const half = () => new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(sse({ response: 'Een eerste zin. Een half antwoord' }))) }, pull() { throw new Error('afgebroken') } })
  const { env, aiCalls } = setup({ [MAIN]: half, [RESERVE]: () => ok('mag niet gebeuren') })
  const { events, text } = await chat(env)
  assert.equal(text, 'Een eerste zin.', 'de volledige zin is getoond, de halve niet (het bedragenfilter houdt een zin vast tot hij af is)')
  assert.equal(events.at(-1).t, 'error')
  assert.deepEqual(aiCalls.map((c) => c.model), [MAIN])
})

test('het reservemodel kan ook een tooloproep doen (formulier invullen)', async () => {
  const call = () => streamOf(sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'a', function: { name: 'prefill_contact_form', arguments: '{"message":"Ik wil een webshop"}' } }] } }] }, '[DONE]'))
  const { env } = setup({ [MAIN]: () => { throw new Error('storing') }, [RESERVE]: call })
  const { events } = await chat(env, { messages: [user('Vul het formulier in')], turnstileToken: 't' })
  assert.equal(events.find((e: any) => e.t === 'prefill')?.message, 'Ik wil een webshop')
})

test('ongeldige JSON in BERN_FALLBACK_MODEL_OPTIONS wordt genegeerd (het model werkt dan met de standaardinstellingen)', async () => {
  const { env, aiCalls } = setup({ [MAIN]: () => { throw new Error('storing') }, [RESERVE]: () => ok('ok') }, { BERN_FALLBACK_MODEL_OPTIONS: '{kapot' })
  const { text } = await chat(env)
  assert.equal(text, 'ok')
  assert.equal(aiCalls[1].inputs.reasoning, undefined)
})

test('een halve zin wordt nooit getoond: valt het model weg voordat er één zin af is, dan mag het reservemodel gewoon opnieuw beginnen', async () => {
  const half = () => new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(sse({ response: 'Een half antwoord zonder eind' }))) }, pull() { throw new Error('afgebroken') } })
  const { env, aiCalls } = setup({ [MAIN]: half, [RESERVE]: () => ok('Een volledig antwoord van het reservemodel.') })
  const { events, text } = await chat(env)
  assert.equal(text, 'Een volledig antwoord van het reservemodel.')
  assert.ok(!events.some((e: any) => e.t === 'error' || e.t === 'fallback'))
  assert.deepEqual(aiCalls.map((c) => c.model), [MAIN, RESERVE])
})
