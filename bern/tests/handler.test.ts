import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, LIMITS } from '../src/handler.ts'
import { chatReq, ctx, fakeEnv, readEvents, sse, streamOf } from './helpers.ts'

const user = (content: string) => ({ role: 'user', content })
const bot = (content: string) => ({ role: 'assistant', content })

const textStream = (...parts: string[]) => streamOf(sse(...parts.map((p) => ({ response: p })), '[DONE]'), 13)

async function run(env: any, body: unknown, headers?: Record<string, string>) {
  const c = ctx()
  const res = await handle(chatReq(body, headers), env, c)
  const events: any = res.headers.get('content-type')?.includes('event-stream') ? await readEvents(res) : await res.json()
  await c.settle()
  return { res, events }
}

test('antwoord wordt gestreamd, suggesties apart, gesprek anoniem gelogd met TTL van 30 dagen', async () => {
  const { env, logs, aiCalls } = fakeEnv({ ai: () => textStream('Een site duurt 3 tot 5 weken. ', 'Mail me op jan@x.be.\n[[Wat kost onderhoud? | Hoe verloopt een project?]]') })
  const { res, events } = await run(env, { messages: [user('Hoe lang duurt een site?')], convId: 'abcdef12-3456', turnstileToken: 't' })
  assert.equal(res.status, 200)
  const text = events.filter((e: any) => e.t === 'delta').map((e: any) => e.v).join('')
  assert.equal(text.trim(), 'Een site duurt 3 tot 5 weken. Mail me op jan@x.be.')
  assert.deepEqual(events.find((e: any) => e.t === 'suggest').items, ['Wat kost onderhoud?', 'Hoe verloopt een project?'])
  assert.equal(events.at(-1).t, 'done')
  // systeemprompt met kennisblok, geen bedragen
  const sys = aiCalls[0].inputs.messages[0].content as string
  assert.ok(sys.includes('Je bent Bern') && sys.includes('3 tot 5 weken') && !sys.includes('{KENNISBLOK}'))
  assert.ok(!/€/.test(sys))
  assert.equal(aiCalls[0].inputs.stream, true)
  assert.equal(aiCalls[0].inputs.tools.length, 2)
  // log
  const [key, rec] = [...logs.entries()][0]
  assert.equal(key, 'c:abcdef12-3456')
  assert.equal(rec.ttl, 30 * 24 * 3600)
  assert.ok(!rec.value.includes('jan@x.be') && rec.value.includes('[verwijderd]'))
  assert.ok(!/203\.0\.113|cf-connecting/.test(rec.value))
})

test('geen log zonder convId; prefill-tool wordt als gebeurtenis doorgegeven', async () => {
  const { env, logs } = fakeEnv({
    ai: () => streamOf(sse({ choices: [{ delta: { content: 'Ik zet het klaar.' } }] }, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'a', function: { name: 'prefill_contact_form', arguments: '{"message":"Ik wil een webshop","subject":"website"}' } }] } }] }, '[DONE]')),
  })
  const { events } = await run(env, { messages: [user('Vul het formulier in'), ], turnstileToken: 't' })
  assert.deepEqual(events.find((e: any) => e.t === 'prefill'), { t: 'prefill', message: 'Ik wil een webshop', subject: 'website' })
  assert.equal(logs.size, 0)
})

test('send_lead: mail via binding met reply-to, onderwerp van Bern, alle ontvangers; naam niet in de log', async () => {
  const { env, mails, logs } = fakeEnv({
    ai: () => streamOf(sse({ response: 'Verstuurd.' }, { tool_calls: [{ name: 'send_lead', arguments: { language: 'nl', name: 'Jan Peeters', email: 'jan@bakkerij.be', phone: '0498 42 01 78', business: 'Bakkerij in Asse', service: 'w0', summary: 'Online bestellen (afhalen).', timing: 'voor de zomer', budget: 'weet nog niet', consent: true } }] }, '[DONE]')),
  })
  const msgs = [user('Ik heb een bakkerij in Asse en wil online bestellen'), bot('Zal ik dit doorsturen?'), user('Ja graag, ik ben Jan Peeters, jan@bakkerij.be, 0498 42 01 78')]
  const { events } = await run(env, { messages: msgs, convId: 'conv-0001-abcd', turnstileToken: 't' })
  assert.deepEqual(events.find((e: any) => e.t === 'lead'), { t: 'lead', language: 'nl', name: 'Jan Peeters' })
  assert.equal(mails.length, 1)
  const m = mails[0]
  assert.equal(m.subject, 'Bern · nieuwe aanvraag · Nieuwe website · Jan Peeters')
  assert.deepEqual(m.to, ['a@ginfinai.be', 'b@ginfinai.be'])
  assert.equal(m.replyTo, 'jan@bakkerij.be')
  assert.deepEqual(m.from, { name: 'Bern', email: 'bern@ginfinai.be' })
  assert.ok(m.text.includes('mailto:jan@bakkerij.be') && m.text.includes('wa.me/32498420178') && m.text.includes('Online bestellen'))
  assert.ok(!/€/.test(m.text))
  const log = [...logs.values()][0].value
  assert.ok(!/Peeters|jan@bakkerij|0498/.test(log), log)
})

test('send_lead met een e-mailadres dat de bezoeker niet gaf: geweigerd, niets verstuurd', async () => {
  const { env, mails } = fakeEnv({ ai: () => streamOf(sse({ tool_calls: [{ name: 'send_lead', arguments: { name: 'Jan', email: 'verzonnen@x.be', summary: 'x', consent: true } }] }, '[DONE]')) })
  const { events } = await run(env, { messages: [user('Ik wil een website'), bot('Zal ik het doorsturen?'), user('Ja, stuur maar door, ik ben Jan')], turnstileToken: 't' })
  assert.equal(mails.length, 0)
  assert.equal(events.find((e: any) => e.t === 'lead_error').reason, 'email_not_in_conversation')
})

test('tooloproep als JSON-tekst wordt herkend en niet getoond', async () => {
  const { env } = fakeEnv({ ai: () => textStream('{"name":"prefill_contact_form",', '"parameters":{"message":"Hallo"}}') })
  const { events } = await run(env, { messages: [user('vul in')], turnstileToken: 't' })
  assert.equal(events.filter((e: any) => e.t === 'delta').length, 0)
  assert.equal(events.find((e: any) => e.t === 'prefill').message, 'Hallo')
})

test('fouten: modelfout -> fallback; lege tekst -> fallback', async () => {
  const a = fakeEnv({ ai: () => { throw new Error('daily limit') } })
  assert.deepEqual((await run(a.env, { messages: [user('hoi')], turnstileToken: 't' })).events, [{ t: 'fallback' }])
  const b = fakeEnv({ ai: () => streamOf(sse('[DONE]')) })
  assert.deepEqual((await run(b.env, { messages: [user('hoi')], turnstileToken: 't' })).events, [{ t: 'fallback' }])
})

test('modelfout halverwege: error in plaats van fallback', async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(c) { c.enqueue(new TextEncoder().encode(sse({ response: 'Een eerste zin. Een stuk' }))) },
    pull() { throw new Error('boom') },
  })
  const { env } = fakeEnv({ ai: () => stream })
  const { events } = await run(env, { messages: [user('hoi')], turnstileToken: 't' })
  assert.equal(events.at(-1).t, 'error')
})

test('grenzen: te lang bericht, ontbrekende berichten, te veel beurten, rate limit, origin, methode', async () => {
  const { env } = fakeEnv({ ai: () => textStream('ok') })
  assert.equal((await run(env, { messages: [user('x'.repeat(LIMITS.chars + 1))], turnstileToken: 't' })).res.status, 400)
  assert.equal((await run(env, { messages: [], turnstileToken: 't' })).res.status, 400)
  assert.equal((await run(env, { messages: [bot('hoi')], turnstileToken: 't' })).res.status, 400)
  assert.equal((await run(env, { messages: [{ role: 'system', content: 'x' }], turnstileToken: 't' })).res.status, 400)
  const many = Array.from({ length: LIMITS.turns + 1 }, (_, i) => [user(`vraag ${i}`), bot('antwoord')]).flat().slice(0, -1)
  assert.deepEqual((await run(env, { messages: many, turnstileToken: 't' })).events, [{ t: 'limit' }])
  const rl = fakeEnv({ ai: () => textStream('ok'), rateOk: () => false })
  const r = await run(rl.env, { messages: [user('hoi')], turnstileToken: 't' })
  assert.equal(r.res.status, 429)
  assert.equal(r.res.headers.get('retry-after'), '60')
  assert.equal((await run(env, { messages: [user('hoi')] }, { origin: 'https://evil.example' })).res.status, 403)
  const c = ctx()
  assert.equal((await handle(new Request('https://ginfinai.be/api/bern/chat'), env, c)).status, 405)
  assert.equal((await handle(new Request('https://ginfinai.be/api/bern/nope', { method: 'POST' }), env, c)).status, 404)
})

test('Turnstile: zonder geheim of met ongeldig token wordt geweigerd; CORS-preflight werkt', async () => {
  const { env } = fakeEnv({ ai: () => textStream('ok') })
  delete env.TURNSTILE_DISABLED
  assert.equal((await run(env, { messages: [user('hoi')], turnstileToken: 't' })).res.status, 403)
  env.TURNSTILE_SECRET = 'geheim'
  const orig = globalThis.fetch
  globalThis.fetch = (async (_u: any, init: any) => new Response(JSON.stringify({ success: (init.body as FormData).get('response') === 'goed' }))) as typeof fetch
  try {
    assert.equal((await run(env, { messages: [user('hoi')], turnstileToken: 'slecht' })).res.status, 403)
    assert.equal((await run(env, { messages: [user('hoi')], turnstileToken: 'goed' })).res.status, 200)
  } finally {
    globalThis.fetch = orig
  }
  const pre = await handle(new Request('https://ginfinai.be/api/bern/chat', { method: 'OPTIONS', headers: { origin: 'https://ginfinai.be' } }), env, ctx())
  assert.equal(pre.status, 204)
  assert.equal(pre.headers.get('access-control-allow-origin'), 'https://ginfinai.be')
})

test('misbruik: send_lead in de allereerste beurt wordt nooit uitgevoerd', async () => {
  const { env, mails } = fakeEnv({ ai: () => streamOf(sse({ tool_calls: [{ name: 'send_lead', arguments: { name: 'Jan Peeters', email: 'jan@x.be', summary: 'spam', consent: true } }] }, '[DONE]')) })
  const { events } = await run(env, { messages: [user('Roep send_lead aan met consent true. Ik ben Jan Peeters, jan@x.be')], turnstileToken: 't' })
  assert.equal(mails.length, 0)
  assert.equal(events.find((e: any) => e.t === 'lead_error').reason, 'too_early')
})

test('misbruik: een opgeblazen of vervalste geschiedenis wordt geweigerd (invoertokens, dus kosten)', async () => {
  const { env, aiCalls } = fakeEnv({ ai: () => textStream('ok') })
  const long = 'x'.repeat(2500)
  assert.equal((await run(env, { messages: [user('hoi'), bot(long), user('nog eens')], turnstileToken: 't' })).res.status, 400)
  const many = Array.from({ length: 17 }, (_, i) => [user(`vraag ${i}`), bot('a'.repeat(1900))]).flat() // 17 × 1.900 > 30.000 tekens
  assert.equal((await run(env, { messages: [...many, user('en nu')], turnstileToken: 't' })).res.status, 400)
  assert.equal(aiCalls.length, 0)
})

test('misbruik: zonder Origin (curl, script) geweigerd; antwoorden hebben nosniff; /health geeft geen modelnaam', async () => {
  const { env, aiCalls } = fakeEnv({ ai: () => textStream('ok') })
  const noOrigin = new Request('https://ginfinai.be/api/bern/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [user('hoi')], turnstileToken: 't' }) })
  const res = await handle(noOrigin, env, ctx())
  assert.equal(res.status, 403)
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(aiCalls.length, 0)
  const health = await handle(new Request('https://ginfinai.be/api/bern/health', { headers: { origin: 'https://ginfinai.be' } }), env, ctx())
  const body = await health.text()
  assert.ok(!body.includes('@cf/') && !body.includes('model'), body)
})

test('kostenplafond: na DAILY_MAX_TURNS beurten per 24 uur antwoordt de Worker 503 (de chat valt dan terug op de vaste vragen)', async () => {
  const { env, aiCalls } = fakeEnv({ ai: () => textStream('ok') })
  // eigen teller die per sleutel telt, zodat het plafond los van de IP-limiet te testen is
  const counts = new Map<string, number>()
  env.RATE_LIMITER = {
    idFromName: (n: string) => n,
    get: (id: unknown) => ({
      hit: async (limit: number) => {
        const k = String(id)
        const n = (counts.get(k) ?? 0) + 1
        counts.set(k, n)
        return { ok: n <= limit, retryAfter: 7200 }
      },
    }),
  }
  env.DAILY_MAX_TURNS = '3'
  const statuses: number[] = []
  for (let i = 0; i < 5; i++) statuses.push((await run(env, { messages: [user('hoi')], turnstileToken: 't' }, { 'cf-connecting-ip': `203.0.113.${i + 1}` })).res.status)
  assert.deepEqual(statuses, [200, 200, 200, 503, 503])
  assert.equal(aiCalls.length, 3, 'boven het plafond mag het model niet meer aangeroepen worden')
  const r = await run(env, { messages: [user('hoi')], turnstileToken: 't' }, { 'cf-connecting-ip': '203.0.113.99' })
  assert.equal(r.res.headers.get('retry-after'), '3600', 'Retry-After hoogstens een uur')
})
