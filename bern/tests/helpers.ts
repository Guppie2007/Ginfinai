import type { Env } from '../src/env.ts'

export const sse = (...objs: unknown[]) => objs.map((o) => `data: ${typeof o === 'string' ? o : JSON.stringify(o)}\n\n`).join('')

/** Een stream die in stukjes van `size` tekens aankomt (om afgebroken regels te testen) */
export function streamOf(text: string, size = 7): ReadableStream<Uint8Array> {
  const enc = new TextEncoder()
  let i = 0
  return new ReadableStream({
    pull(c) {
      if (i >= text.length) return c.close()
      c.enqueue(enc.encode(text.slice(i, i + size)))
      i += size
    },
  })
}

export type Sent = { from: unknown; to: string[]; replyTo?: string; subject: string; text: string }

export function fakeEnv(opts: { ai: (model: string, inputs: any) => unknown; rateOk?: () => boolean }) {
  const mails: Sent[] = []
  const logs = new Map<string, { value: string; ttl?: number }>()
  const aiCalls: { model: string; inputs: any }[] = []
  const env: Env = {
    AI: {
      async run(model, inputs) {
        aiCalls.push({ model, inputs })
        return opts.ai(model, inputs)
      },
    },
    EMAIL: {
      async send(m) {
        mails.push(m as Sent)
        return { messageId: 'x' }
      },
    },
    BERN_LOGS: {
      async put(key, value, o) {
        logs.set(key, { value, ttl: o?.expirationTtl })
      },
    },
    RATE_LIMITER: {
      idFromName: (n) => n,
      get: () => ({ hit: async () => ({ ok: opts.rateOk ? opts.rateOk() : true, retryAfter: 60 }) }),
    },
    BERN_MODEL: '@cf/test/model',
    CONTACT_TO: 'a@ginfinai.be,b@ginfinai.be',
    BERN_FROM: 'Bern <bern@ginfinai.be>',
    ALLOWED_ORIGINS: 'https://ginfinai.be',
    TURNSTILE_DISABLED: '1',
  }
  return { env, mails, logs, aiCalls }
}

export const ctx = () => {
  const pending: Promise<unknown>[] = []
  return { waitUntil: (p: Promise<unknown>) => void pending.push(p), settle: () => Promise.all(pending) }
}

export async function readEvents(res: Response): Promise<any[]> {
  const text = await res.text()
  return text
    .split('\n\n')
    .filter((b) => b.startsWith('data: '))
    .map((b) => JSON.parse(b.slice(6)))
}

export const chatReq = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://ginfinai.be/api/bern/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://ginfinai.be', 'cf-connecting-ip': '203.0.113.7', ...headers },
    body: JSON.stringify(body),
  })
