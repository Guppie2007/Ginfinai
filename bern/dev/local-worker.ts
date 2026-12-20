/**
 * Bern lokaal draaien ZONDER Cloudflare-account: de echte Worker (src/handler.ts) in workerd, met een nepmodel
 * dat in woordjes streamt (zodat de chat in de browser getest kan worden). Start met `npm run dev:local`
 * en zet in de site NEXT_PUBLIC_BERN_URL=http://localhost:8789/api/bern.
 *
 * Trefwoorden in de vraag sturen het nepmodel: "formulier" (vult het contactformulier in),
 * "doorsturen" (send_lead; geef naam en e-mail in dezelfde vraag), "stuk" (het hoofdmodel faalt: het reservemodel antwoordt), "allesstuk" (beide falen: de terugvaloptie).
 */
import { handle } from '../src/handler.ts'
import type { Env } from '../src/env.ts'

export { RateLimiter } from '../src/rate-limiter-do.ts'

const enc = new TextEncoder()
const sse = (o: unknown) => enc.encode(`data: ${JSON.stringify(o)}\n\n`)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function stream(parts: unknown[], delay = 60, first = 600) {
  return new ReadableStream<Uint8Array>({
    async start(c) {
      await sleep(first)
      for (const p of parts) {
        c.enqueue(sse(p))
        await sleep(delay)
      }
      c.enqueue(enc.encode('data: [DONE]\n\n'))
      c.close()
    },
  })
}
const words = (s: string) => s.split(/(?<= )/).map((response) => ({ response }))

const fakeAi = {
  async run(model: string, inputs: any) {
    const last: string = inputs.messages[inputs.messages.length - 1].content
    const mail = /[\w.+-]+@[\w-]+\.[\w.]+/.exec(last)?.[0]
    // "allesstuk": elk model faalt; "stuk": alleen het hoofdmodel (het reservemodel antwoordt dan, met een herkenbaar woord)
    if (/allesstuk/i.test(last)) throw new Error('nepfout: storing bij elk model')
    if (/stuk/i.test(last)) {
      if (model === 'nepmodel') throw new Error('nepfout: storing bij het hoofdmodel')
      return stream([...words('Dit antwoord komt van het reservemodel. Een nieuwe website is meestal klaar in 3 tot 5 weken. ')])
    }
    if (/formulier/i.test(last))
      return stream([...words('Prima, ik zet het formulier voor u klaar. '), { tool_calls: [{ name: 'prefill_contact_form', arguments: { message: 'Ik wil graag een offerte voor een nieuwe website.', subject: 'website', budget: 'unsure' } }] }])
    if (/doorsturen/i.test(last) && mail)
      return stream([{ tool_calls: [{ name: 'send_lead', arguments: { language: 'nl', name: last.match(/ik ben ([A-Z]\w+(?: [A-Z]\w+)?)/i)?.[1] ?? 'Bezoeker', email: mail, service: 'w0', summary: 'Wil graag een nieuwe website.', consent: true } }] }])
    return stream([...words('Een nieuwe website is meestal klaar in 3 tot 5 weken. Gaat het om een volledig nieuwe site? '), ...words('\n[[Wat kost onderhoud? | Hoe verloopt een project?]]')])
  },
}

export default {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => handle(req, { ...env, AI: fakeAi }, ctx),
}
