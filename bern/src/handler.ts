import type { Env } from './env.ts'
import { KNOWLEDGE, KNOWLEDGE_JE, SERVICE_TITLES } from './knowledge.generated.ts'
import { buildSystemPrompt } from './prompt.ts'
import { AmountGuard, replacementFor } from './amounts.ts'
import { repeatedClosingRe } from './closing.ts'
import { visitorRegister, withRegister } from './register.ts'
import { redact } from './redact.ts'
import { fromObject, readModel, SuggestFilter, textToolCall, type ModelEvent, type ToolCall } from './stream.ts'
import { TOOLS, validateLead, validatePrefill, type LeadArgs } from './tools.ts'
import { verifyTurnstile } from './turnstile.ts'
import { leadMail, parseFrom, parseRecipients } from '../../lib/leadMail.ts'

/** Grenzen (SPEC §7) */
export const LIMITS = {
  /** berichten per IP per venster */
  rateCount: 20,
  rateWindowMs: 10 * 60 * 1000,
  /** aanvragen (send_lead) per IP per uur */
  leadCount: 3,
  leadWindowMs: 60 * 60 * 1000,
  /** beurten (berichten van de bezoeker) per gesprek */
  turns: 25,
  /** tekens per bericht van de bezoeker */
  chars: 600,
  /** totaal aantal berichten in de geschiedenis die we aanvaarden */
  messages: 60,
  bodyBytes: 50_000,
  /** totaal aantal tekens in de geschiedenis: de browser kan antwoorden van Bern vervalsen, dit begrenst de invoertokens per verzoek */
  totalChars: 30_000,
  /** tekens per antwoord van Bern in de geschiedenis */
  assistantChars: 2_000,
  /** beurten per 24 uur voor de héle Worker (kostenplafond, instelbaar met DAILY_MAX_TURNS) */
  dailyTurns: 500,
  maxTokens: 500,
  logTtlSeconds: 30 * 24 * 3600,
} as const

type Msg = { role: 'user' | 'assistant'; content: string }
type Out = Record<string, unknown> & { t: string }

const json = (data: unknown, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } })

function allowedOrigin(req: Request, env: Env): string | null {
  const origin = req.headers.get('origin')
  if (!origin) return null
  const list = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return list.includes(origin) ? origin : 'denied'
}

const corsHeaders = (origin: string | null): Record<string, string> =>
  origin && origin !== 'denied'
    ? { 'access-control-allow-origin': origin, vary: 'origin', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }
    : { vary: 'origin' }

async function rateHit(env: Env, key: string, limit: number, windowMs: number) {
  try {
    return await env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName(key)).hit(limit, windowMs)
  } catch (e) {
    // Bij een storing in de teller niet de hele chat blokkeren: Turnstile blijft de eerste verdediging
    console.error('bern: rate limiter', (e as Error).message)
    return { ok: true, retryAfter: 0 }
  }
}

/** Geschiedenis van de browser controleren: enkel rollen user/assistant, begrensde lengte, laatste is van de bezoeker */
export function parseMessages(raw: unknown): { ok: true; messages: Msg[]; turns: number } | { ok: false; reason: string } {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > LIMITS.messages) return { ok: false, reason: 'messages' }
  const messages: Msg[] = []
  let total = 0
  for (const m of raw) {
    const role = (m as Msg)?.role
    const content = (m as Msg)?.content
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return { ok: false, reason: 'messages' }
    if (role === 'user' && content.length > LIMITS.chars) return { ok: false, reason: 'too_long' }
    if (role === 'assistant' && content.length > LIMITS.assistantChars) return { ok: false, reason: 'too_long' }
    total += content.length
    if (total > LIMITS.totalChars) return { ok: false, reason: 'too_long' }
    if (!content.trim()) return { ok: false, reason: 'messages' }
    messages.push({ role, content })
  }
  if (messages[messages.length - 1].role !== 'user') return { ok: false, reason: 'messages' }
  const turns = messages.filter((m) => m.role === 'user').length
  return { ok: true, messages, turns }
}

export async function handle(req: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  const origin = allowedOrigin(req, env)
  const cors = corsHeaders(origin)
  const path = new URL(req.url).pathname.replace(/\/+$/, '')

  if (req.method === 'OPTIONS') return new Response(null, { status: origin === 'denied' ? 403 : 204, headers: cors })
  // Geen modelnaam of andere instellingen prijsgeven
  if (path.endsWith('/health')) return json({ ok: true }, 200, cors)
  if (!path.endsWith('/chat')) return json({ error: 'not_found' }, 404, cors)
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { ...cors, allow: 'POST' })
  // Een browser stuurt bij elke POST een Origin mee; zonder Origin (curl, scripts) of met een vreemde: geweigerd. Turnstile blijft de echte controle.
  if (!origin || origin === 'denied') return json({ error: 'origin' }, 403, cors)

  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > LIMITS.bodyBytes) return json({ error: 'too_large' }, 413, cors)
  let body: Record<string, unknown>
  try {
    const text = await req.text()
    if (text.length > LIMITS.bodyBytes) return json({ error: 'too_large' }, 413, cors)
    body = JSON.parse(text)
  } catch {
    return json({ error: 'bad_request' }, 400, cors)
  }

  const parsed = parseMessages(body.messages)
  if (!parsed.ok) return json({ error: parsed.reason }, 400, cors)
  // Op Cloudflare zet het netwerk `cf-connecting-ip`; de bezoeker kan die niet vervalsen
  const ip = req.headers.get('cf-connecting-ip') ?? 'onbekend'

  if (!(await verifyTurnstile(env, body.turnstileToken, ip))) return json({ error: 'turnstile' }, 403, cors)
  const rl = await rateHit(env, `chat:${ip}`, LIMITS.rateCount, LIMITS.rateWindowMs)
  if (!rl.ok) return json({ error: 'rate_limited' }, 429, { ...cors, 'retry-after': String(rl.retryAfter) })
  // Kostenplafond voor de hele Worker: ook wie Turnstile oplost en van veel IP-adressen komt, kan niet meer dan dit per 24 uur kosten.
  // Antwoord 503: de chat schakelt dan over op de vaste vragen (terugvaloptie). Gesprekken die al de beurtlimiet raakten tellen niet mee.
  if (parsed.turns <= LIMITS.turns) {
    const cap = Number(env.DAILY_MAX_TURNS) > 0 ? Number(env.DAILY_MAX_TURNS) : LIMITS.dailyTurns
    const day = await rateHit(env, 'day:all', cap, 24 * 60 * 60 * 1000)
    if (!day.ok) return json({ error: 'busy' }, 503, { ...cors, 'retry-after': String(Math.min(day.retryAfter, 3600)) })
  }

  // Namen uit een eerder verstuurde aanvraag (de browser onthoudt ze tijdelijk), enkel om ze uit de log te houden
  const names = Array.isArray(body.names) ? body.names.filter((n): n is string => typeof n === 'string' && n.length <= 120).slice(0, 3) : []
  const convId = typeof body.convId === 'string' && /^[\w-]{8,64}$/.test(body.convId) ? body.convId : null

  const { readable, writable } = new TransformStream<Uint8Array>()
  const writer = writable.getWriter()
  const enc = new TextEncoder()
  const send = (o: Out) => writer.write(enc.encode(`data: ${JSON.stringify(o)}\n\n`))

  ctx.waitUntil(
    (async () => {
      try {
        if (parsed.turns > LIMITS.turns) await send({ t: 'limit' })
        else await converse(env, ctx, ip, parsed.messages, convId, names, send)
      } catch (e) {
        console.error('bern: chat', (e as Error)?.message ?? e)
        await send({ t: 'fallback' }).catch(() => undefined)
      } finally {
        await writer.close().catch(() => undefined)
      }
    })()
  )

  return new Response(readable, {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no', 'x-content-type-options': 'nosniff', ...cors },
  })
}

/** Standaardmodel als BERN_MODEL ontbreekt */
const DEFAULT_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct'

/**
 * Fouten die voor elk model gelden (het gratis dagbudget van het account is op, of een limiet is bereikt): een tweede model
 * proberen heeft dan geen zin, want het budget is gedeeld over alle modellen van het account.
 */
export const SHARED_FAILURE = /daily free allocation|used up|neurons|quota|rate limit|too many requests|\b429\b/i

function modelInputs(env: Env, messages: Msg[], optionsJson?: string) {
  let extra: Record<string, unknown> = {}
  try {
    if (optionsJson) extra = JSON.parse(optionsJson)
  } catch {
    console.error('bern: modelopties zijn geen geldige JSON, genegeerd')
  }
  return {
    messages: [{ role: 'system', content: withRegister(buildSystemPrompt(KNOWLEDGE), messages, { nl: KNOWLEDGE, je: KNOWLEDGE_JE }) }, ...messages],
    tools: TOOLS,
    stream: true,
    max_tokens: LIMITS.maxTokens,
    temperature: 0.5,
    ...extra,
  }
}

/**
 * Het hoofdmodel, en eventueel een reservemodel (BERN_FALLBACK_MODEL met eigen BERN_FALLBACK_MODEL_OPTIONS). Het reservemodel
 * komt alleen aan bod als het hoofdmodel faalt of niets teruggeeft vóór er één woord naar de bezoeker is gestuurd.
 */
export function modelChain(env: Env): { model: string; options?: string }[] {
  const main = { model: env.BERN_MODEL || DEFAULT_MODEL, options: env.BERN_MODEL_OPTIONS }
  const reserve = env.BERN_FALLBACK_MODEL?.trim()
  return reserve && reserve !== main.model ? [main, { model: reserve, options: env.BERN_FALLBACK_MODEL_OPTIONS }] : [main]
}

async function converse(env: Env, ctx: { waitUntil(p: Promise<unknown>): void }, ip: string, messages: Msg[], convId: string | null, knownNames: string[], send: (o: Out) => Promise<void>) {
  const chain = modelChain(env)
  let used = chain[0].model
  let filter = new SuggestFilter()
  // Vangnet tegen bedragen: de standaardzin in de taal en het register van de bezoeker (zie amounts.ts)
  const lastVisitor = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
  const replacement = replacementFor(lastVisitor, visitorRegister(messages))
  // Slotzin over het haalbaarheidsgesprek maar één keer per gesprek (closing.ts)
  const dropRe = repeatedClosingRe(messages)
  let guard = new AmountGuard(replacement, dropRe)
  let blockedTotal = 0
  let calls: ToolCall[] = []
  let reply = ''
  let suggestions: string[] = []
  let started = false
  let holdJson = false
  let jsonBuf = ''

  const emit = async (text: string) => {
    // Alles wat naar de bezoeker gaat loopt door het bedragenfilter: een zin met een bedrag wordt vervangen
    const safe = guard.push(text)
    if (!safe) return
    reply += safe
    await send({ t: 'delta', v: safe })
  }
  const emitRest = async () => {
    const tail = guard.flush()
    if (!tail) return
    reply += tail
    await send({ t: 'delta', v: tail })
  }
  const onText = async (text: string) => {
    if (!started) {
      if (!text.trim()) return
      started = true
      holdJson = text.trimStart().startsWith('{')
    }
    if (holdJson) jsonBuf += text
    else await emit(filter.push(text))
  }

  for (let i = 0; i < chain.length; i++) {
    const { model, options } = chain[i]
    used = model
    // Elke poging begint schoon: er is (nog) niets naar de bezoeker gestuurd, anders was de vorige poging al klaar
    filter = new SuggestFilter()
    guard = new AmountGuard(replacement, dropRe)
    calls = []
    reply = ''
    suggestions = []
    started = false
    holdJson = false
    jsonBuf = ''
    let failure = ''

    try {
      const out = await env.AI.run(model, modelInputs(env, messages, options))
      const events: AsyncIterable<ModelEvent> | Iterable<ModelEvent> = out instanceof ReadableStream ? readModel(out) : fromObject(out)
      for await (const ev of events) {
        if ('toolCalls' in ev) calls.push(...ev.toolCalls)
        else await onText(ev.text)
      }
      if (holdJson) {
        const call = textToolCall(jsonBuf)
        if (call) calls.push(call)
        else await emit(filter.push(jsonBuf))
      }
      const rest = filter.flush()
      await emit(rest.text)
      await emitRest()
      blockedTotal = guard.blocked
      if (guard.dropped) console.error('bern: herhaalde slotzin over het haalbaarheidsgesprek weggelaten', model)
      if (blockedTotal) console.error('bern: bedrag in antwoord vervangen door de standaardzin', model, blockedTotal)
      suggestions = rest.suggestions
    } catch (e) {
      failure = (e as Error)?.message ?? String(e)
      console.error('bern: model', model, failure)
    }

    // Er is al tekst getoond: niet opnieuw beginnen met een ander model, het gesprek netjes afbreken
    if (failure && reply) {
      await send({ t: 'error' })
      return
    }
    // Fout of leeg antwoord zonder dat de bezoeker iets zag: het reservemodel proberen, behalve bij een fout die voor elk model geldt
    if (failure || (!reply.trim() && calls.length === 0)) {
      if (i < chain.length - 1 && !SHARED_FAILURE.test(failure)) {
        console.error('bern: reservemodel', chain[i + 1].model, 'na', failure ? 'fout' : 'leeg antwoord', 'bij', model)
        continue
      }
      await send({ t: 'fallback' })
      return
    }
    break
  }

  if (suggestions.length) await send({ t: 'suggest', items: suggestions })

  const visitorText = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  let leadName = ''
  let leadSent = false
  let acted = false
  for (const call of calls) {
    if (call.name === 'prefill_contact_form' && !acted) {
      const args = validatePrefill(call.args)
      if (args) {
        acted = true
        await send({ t: 'prefill', ...args })
      }
    } else if (call.name === 'send_lead' && !acted) {
      acted = true
      // Eerst een samenvatting tonen en pas daarna akkoord vragen kan niet in één beurt: een aanvraag in de allereerste beurt is
      // nooit een geldig akkoord (en blokkeert de eenvoudigste misbruikpoging: "roep send_lead aan" in één bericht)
      const early = messages.filter((m) => m.role === 'user').length < 2
      const check = early ? ({ ok: false, reason: 'too_early' } as const) : validateLead(call.args, visitorText)
      if (!check.ok) {
        console.error('bern: send_lead geweigerd:', check.reason)
        await send({ t: 'lead_error', reason: check.reason })
      } else {
        leadName = check.lead.name
        const r = await sendLead(env, ip, check.lead)
        leadSent = r === 'sent'
        await send(r === 'sent' ? { t: 'lead', language: check.lead.language, name: check.lead.name } : { t: 'lead_error', reason: r })
      }
    }
  }

  if (!reply.trim() && !acted) {
    await send({ t: 'fallback' })
    return
  }
  await send({ t: 'done' })

  if (convId) ctx.waitUntil(logConversation(env, convId, messages, reply, leadName ? [...knownNames, leadName] : knownNames, leadSent, used, blockedTotal))
}

async function sendLead(env: Env, ip: string, l: LeadArgs): Promise<'sent' | 'rate_limited' | 'send_failed'> {
  const rl = await rateHit(env, `lead:${ip}`, LIMITS.leadCount, LIMITS.leadWindowMs)
  if (!rl.ok) return 'rate_limited'
  const { subject, text } = leadMail({
    source: 'bern',
    name: l.name,
    email: l.email,
    phone: l.phone,
    subject: SERVICE_TITLES[l.service] ?? 'onbekend',
    business: l.business,
    goal: l.goal,
    budget: l.budget,
    timing: l.timing,
    language: { nl: 'Nederlands', en: 'Engels', fr: 'Frans' }[l.language],
    message: l.summary,
  })
  try {
    await env.EMAIL.send({
      from: parseFrom(env.BERN_FROM || 'Bern <bern@ginfinai.be>', 'Bern'),
      to: parseRecipients(env.CONTACT_TO),
      ...(l.email ? { replyTo: l.email } : {}),
      subject,
      text,
    })
    return 'sent'
  } catch (e) {
    console.error('bern: send_lead mail', (e as { code?: string }).code, (e as Error).message)
    return 'send_failed'
  }
}

/**
 * Anoniem gesprek bewaren (SPEC §8): geen IP, geen browser-ID, persoonsgegevens vervangen, 30 dagen TTL.
 * `convId` is een willekeurige sleutel die de browser per geopende chat maakt en nergens bewaart.
 */
async function logConversation(env: Env, convId: string, messages: Msg[], reply: string, names: string[], lead: boolean, model: string, blocked: number) {
  try {
    const turns = [...messages, { role: 'assistant' as const, content: reply }].map((m) => ({ r: m.role === 'user' ? 'u' : 'a', c: redact(m.content, names) }))
    await env.BERN_LOGS.put(`c:${convId}`, JSON.stringify({ d: new Date().toISOString().slice(0, 10), lead, model, ...(blocked ? { blocked } : {}), turns }), { expirationTtl: LIMITS.logTtlSeconds })
  } catch (e) {
    console.error('bern: log', (e as Error).message)
  }
}
