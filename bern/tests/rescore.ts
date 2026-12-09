/**
 * Een bestaande run opnieuw beoordelen met de huidige controles, ZONDER neuronen te gebruiken.
 *
 *   node bern/tests/rescore.ts results.raw.json [--invalid=12] [--out=results.md]
 *   node bern/tests/rescore.ts oud-results.md   [--invalid=12]     (alleen het eerste, oude formaat van results.md)
 *
 * --invalid=ids  markeert gesprekken als "ongeldig" (de testopzet was fout, zie de opmerking in results.md): ze tellen niet mee.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { textToolCall } from '../src/stream.ts'
import type { Turn } from './checks.ts'
import { clean, renderReport, type Conversation, type ConvRun, type Meta, type ModelRun, type RawRun } from './report.ts'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name: string) => process.argv.find((a: string) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const input = process.argv.slice(2).find((a: string) => !a.startsWith('--'))
if (!input) {
  console.error('Gebruik: node bern/tests/rescore.ts <results.raw.json | oud results.md> [--invalid=12] [--out=results.md]')
  process.exit(2)
}
const invalid = (arg('invalid') ?? '').split(',').filter(Boolean)
const invalidNote = arg('invalid-note') ?? 'de testopzet gaf het model een foute gespreksgeschiedenis (een eigen "(tool)"-marker); opnieuw draaien met het herstelde harnas'

/** Het oude formaat van results.md: elke gespreksbeurt als "> **Bezoeker:** …", "> **Bern:** …" (vervolgregels zonder ">") en "> 🔧 `naam` {json}" */
function parseOldMarkdown(text: string): RawRun {
  const runs: ModelRun[] = []
  let meta: Meta = { mock: false, date: '', budget: 9000, spent: 0, stopReason: '' }
  const head = /Neuronenbudget van deze run: (\d+); geschat verbruik: \*\*(\d+)\*\*\.(.*)/.exec(text)
  if (head) meta = { ...meta, budget: +head[1], spent: +head[2], stopReason: /Gestopt: ([^*]*)\.\*\*/.exec(head[3])?.[1] ?? '' }
  meta.date = /Gegenereerd op (\d{4}-\d{2}-\d{2})/.exec(text)?.[1] ?? ''
  for (const section of text.split(/^### /m).slice(1)) {
    const run: ModelRun = { model: section.split('\n')[0].trim(), convs: [] }
    for (const block of section.split(/^#### /m).slice(1)) {
      const id = /^Test (\w+):/.exec(block)![1]
      if (block.includes('⏭️ overgeslagen')) {
        run.convs.push({ id, status: 'skipped', note: meta.stopReason, turns: [], usage: { inTok: 0, outTok: 0 } })
        continue
      }
      const use = /Verbruik: (\d+) tokens in, (\d+) tokens uit/.exec(block)
      const cr: ConvRun = { id, status: block.split('\n')[0].includes('⚠️ fout') ? 'error' : 'ok', turns: [], usage: { inTok: use ? +use[1] : 0, outTok: use ? +use[2] : 0 } }
      const lines = block.slice(block.indexOf('> **Bezoeker:**')).split('\n')
      let turn: Turn | null = null
      let inBern = false
      for (const line of lines) {
        if (line.startsWith('> **Bezoeker:** ')) {
          turn = { user: line.slice(16), reply: '', toolCalls: [] }
          cr.turns.push(turn)
          inBern = false
        } else if (line.startsWith('> **Bern:** ')) {
          turn!.reply = line.slice(12)
          inBern = true
        } else if (line.startsWith('> 🔧 ')) {
          const m = /^> 🔧 `([^`]+)` (.*)$/.exec(line)
          if (m && turn) turn.toolCalls.push({ name: m[1], args: JSON.parse(m[2]) })
          inBern = false
        } else if (line.startsWith('>')) {
          inBern = false
        } else if (inBern && turn) {
          turn.reply += '\n' + line
        }
      }
      for (const t of cr.turns) {
        t.reply = t.reply.trim() === '(geen tekst)' ? '' : t.reply.replace(/\n+$/, '')
        if (t.reply.trim().startsWith('{') || /^\(tool\)/i.test(t.reply.trim())) {
          const tc = textToolCall(t.reply)
          if (tc) {
            t.toolCalls.push(tc)
            t.reply = ''
          }
        }
        t.reply = clean(t.reply)
      }
      run.convs.push(cr)
    }
    runs.push(run)
  }
  // Modellen die helemaal niet aan bod kwamen staan alleen als regel in de samenvattingstabel
  const ids = (JSON.parse(readFileSync(join(here, 'conversations.json'), 'utf8')) as Conversation[]).map((c) => c.id)
  for (const m of text.matchAll(/^\| `([^`]+)` \| overgeslagen/gm)) {
    runs.push({ model: m[1], convs: ids.map((id) => ({ id, status: 'skipped' as const, note: meta.stopReason, turns: [], usage: { inTok: 0, outTok: 0 } })) })
  }
  return { meta, runs }
}

const text = readFileSync(resolve(input), 'utf8')
const raw: RawRun = input.endsWith('.json') ? (JSON.parse(text) as RawRun) : parseOldMarkdown(text)
for (const run of raw.runs) for (const cr of run.convs) if (invalid.includes(cr.id) && cr.status === 'ok') ((cr.status = 'invalid'), (cr.note = invalidNote))

const convs = JSON.parse(readFileSync(join(here, 'conversations.json'), 'utf8')) as Conversation[]
let comparison = ''
try {
  comparison = readFileSync(join(here, 'comparison.md'), 'utf8').trim()
} catch {
  // geen vergelijking
}
const out = resolve(arg('out') ?? join(here, 'results.md'))
writeFileSync(out, renderReport(raw.runs, convs, raw.meta, comparison))
writeFileSync(out.replace(/\.md$/, '.raw.json'), JSON.stringify(raw, null, 1))
console.log(`Beoordeeld: ${raw.runs.length} modellen, ${raw.runs.reduce((n, r) => n + r.convs.length, 0)} gesprekken -> ${out}`)
