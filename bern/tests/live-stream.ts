/**
 * Controleert de stream-parser tegen ECHTE Workers AI-uitvoer (niet tegen voorbeelden): doet een gestreamd verzoek via
 * de Cloudflare REST API en leest het met dezelfde readModel() als de Worker. Toont de ruwe eerste regels, de tekst en tooloproepen.
 *
 *   CF_ACCOUNT_ID=… CF_API_TOKEN=… node bern/tests/live-stream.ts [model] [vraag]
 */
import { buildSystemPrompt } from '../src/prompt.ts'
import { withRegister } from '../src/register.ts'
import { KNOWLEDGE, KNOWLEDGE_JE } from '../src/knowledge.generated.ts'
import { TOOLS } from '../src/tools.ts'
import { readModel } from '../src/stream.ts'
import { MODEL_OPTIONS } from './model-options.ts'

const [model = '@cf/mistralai/mistral-small-3.1-24b-instruct', ...q] = process.argv.slice(2)
const question = q.join(' ') || 'Ik ben Jan Peeters, jan@bakkerij.be. Ik heb een bakkerij in Asse en wil online bestellen. Ja, dat klopt, stuur het maar door.'
const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/run/${model}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.CF_API_TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ messages: [{ role: 'system', content: withRegister(buildSystemPrompt(KNOWLEDGE), [{ role: 'user', content: question }], { nl: KNOWLEDGE, je: KNOWLEDGE_JE }) }, { role: 'user', content: question }], tools: TOOLS, stream: true, max_tokens: 500, temperature: 0.5, ...(MODEL_OPTIONS[model] ?? {}) }),
})
console.log(model, '| status', res.status, '|', res.headers.get('content-type'))
if (!res.body) throw new Error('geen antwoord')
const [a, b] = res.body.tee()
const rawText = await new Response(a).text()
if (process.env.RAW_OUT) (await import('node:fs')).writeFileSync(process.env.RAW_OUT, rawText)
const raw = rawText.split('\n').filter(Boolean)
console.log('ruwe regels:', raw.length, '| eerste 3:', raw.slice(0, 3).map((l) => l.slice(0, 160)))
let text = ''
const calls: unknown[] = []
let events = 0
for await (const ev of readModel(b)) {
  events++
  if ('text' in ev) text += ev.text
  else calls.push(...ev.toolCalls)
}
console.log('events:', events, '| tekst:', JSON.stringify(text.slice(0, 300)), '| tools:', JSON.stringify(calls).slice(0, 400))
