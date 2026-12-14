/**
 * Het antwoord van Workers AI uitlezen (SSE) en de tekst opschonen voor de bezoeker.
 *
 * Workers AI-modellen sturen hun stream in twee vormen:
 *   1. oud:     data: {"response":"tekst"}              (tool_calls komen als volledige lijst)
 *   2. OpenAI:  data: {"choices":[{"delta":{"content":"tekst","tool_calls":[{index,id,function:{name,arguments}}]}}]}
 * Beide worden hier ondersteund, evenals een niet-gestreamd JSON-antwoord. Denkteksten (reasoning) worden genegeerd.
 */

import { TOOL_NAMES } from './tools.ts'

export type ToolCall = { name: string; args: unknown }
export type ModelEvent = { text: string } | { toolCalls: ToolCall[] }

type Slot = { name: string; args: string | Record<string, unknown> }

function parseArgs(a: string | Record<string, unknown>): unknown {
  if (typeof a !== 'string') return a
  const s = a.trim() || '{}'
  try {
    return JSON.parse(s)
  } catch {
    // Herstel: het eerste volledige JSON-object in de tekst (bv. twee objecten achter elkaar, of tekst erna).
    // Een afgekapt object (bv. max_tokens bereikt tijdens het denkwerk van gpt-oss) blijft null: dan weigert de Worker de tool veilig.
  }
  const start = s.indexOf('{')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < s.length; i++) {
    const ch = s[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) {
      try {
        return JSON.parse(s.slice(start, i + 1))
      } catch {
        return null
      }
    }
  }
  return null
}

/** Verzamelt tekst en tooloproepen uit één JSON-stuk van het model */
function consume(j: Record<string, any>, slots: Slot[]): string {
  const choice = j.choices?.[0]
  const delta = choice?.delta ?? choice?.message
  const text = typeof j.response === 'string' ? j.response : typeof delta?.content === 'string' ? delta.content : ''
  const calls: any[] = delta?.tool_calls ?? j.tool_calls ?? []
  for (const c of calls) {
    const fn = c.function ?? c
    // Met index: een stukje van een bestaande oproep. Zonder index: een nieuwe oproep (id of naam aanwezig) of een vervolg.
    const i = typeof c.index === 'number' ? c.index : c.id || fn.name ? slots.length : Math.max(0, slots.length - 1)
    const slot = (slots[i] ??= { name: '', args: '' })
    if (fn.name) slot.name = fn.name
    const piece = fn.arguments ?? fn.parameters
    if (typeof piece === 'string') slot.args = (typeof slot.args === 'string' ? slot.args : '') + piece
    else if (piece && typeof piece === 'object') slot.args = piece
  }
  return text
}

/** Leest de stream van env.AI.run(..., { stream: true }) */
export async function* readModel(stream: ReadableStream<Uint8Array>): AsyncGenerator<ModelEvent> {
  const slots: Slot[] = []
  const dec = new TextDecoder()
  let buf = ''
  let raw = ''
  const handle = function* (line: string): Generator<ModelEvent> {
    const l = line.trim()
    if (!l) return
    if (!l.startsWith('data:')) {
      raw += l
      return
    }
    const payload = l.slice(5).trim()
    if (!payload || payload === '[DONE]') return
    try {
      const text = consume(JSON.parse(payload), slots)
      if (text) yield { text }
    } catch {
      // onvolledig of onbekend stuk: overslaan
    }
  }
  const reader = stream.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      let nl: number
      while ((nl = buf.indexOf('\n')) >= 0) {
        yield* handle(buf.slice(0, nl))
        buf = buf.slice(nl + 1)
      }
    }
    buf += dec.decode()
    yield* handle(buf)
  } finally {
    reader.releaseLock()
  }
  if (raw) {
    // geen SSE maar één JSON-antwoord
    try {
      const text = consume(JSON.parse(raw), slots)
      if (text) yield { text }
    } catch {
      // niets bruikbaars
    }
  }
  const toolCalls = slots.filter((s) => s.name).map((s) => ({ name: s.name, args: parseArgs(s.args) }))
  if (toolCalls.length) yield { toolCalls }
}

/** Een niet-gestreamd antwoord (object) omzetten naar dezelfde gebeurtenissen */
export function* fromObject(r: unknown): Generator<ModelEvent> {
  if (typeof r === 'string') {
    if (r) yield { text: r }
    return
  }
  const slots: Slot[] = []
  const text = consume((r ?? {}) as Record<string, any>, slots)
  if (text) yield { text }
  const toolCalls = slots.filter((s) => s.name).map((s) => ({ name: s.name, args: parseArgs(s.args) }))
  if (toolCalls.length) yield { toolCalls }
}

/**
 * Houdt de suggestieregel `[[Vraag | Vraag]]` uit de tekst voor de bezoeker en geeft ze apart terug.
 * Werkt op stukjes tekst: een afgebroken "[" aan het einde wordt even vastgehouden.
 */
export class SuggestFilter {
  private pending = ''
  private marker = ''
  private inMarker = false

  push(chunk: string): string {
    if (this.inMarker) {
      this.marker += chunk
      return ''
    }
    this.pending += chunk
    const i = this.pending.indexOf('[[')
    if (i >= 0) {
      const safe = this.pending.slice(0, i)
      this.marker = this.pending.slice(i)
      this.pending = ''
      this.inMarker = true
      return safe
    }
    if (this.pending.endsWith('[')) {
      const safe = this.pending.slice(0, -1)
      this.pending = '['
      return safe
    }
    const safe = this.pending
    this.pending = ''
    return safe
  }

  /** Einde van het antwoord: de rest van de tekst en de gevonden suggesties (hoogstens twee) */
  flush(): { text: string; suggestions: string[] } {
    const text = this.pending
    this.pending = ''
    const m = /\[\[([^\]]*)\]?\]?/.exec(this.marker)
    this.marker = ''
    this.inMarker = false
    const suggestions = m
      ? m[1]
          .split('|')
          .map((s) => s.replace(/\s+/g, ' ').trim())
          .filter((s) => s.length >= 2 && s.length <= 80)
          .slice(0, 2)
      : []
    return { text, suggestions }
  }
}

/**
 * Sommige modellen schrijven de tooloproep als JSON-tekst in plaats van via tool_calls (ook gemeten bij Mistral).
 * Een voorafgaande "(tool)"-marker of een codeblok eromheen wordt genegeerd.
 */
export function textToolCall(text: string): ToolCall | null {
  try {
    const cleaned = text.trim().replace(/^\(tool\)\s*/i, '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    const j = JSON.parse(cleaned)
    const name = j?.name ?? j?.function?.name
    const args = j?.arguments ?? j?.parameters ?? j?.function?.arguments
    if (!(TOOL_NAMES as readonly string[]).includes(name)) return null
    return { name, args: typeof args === 'string' ? JSON.parse(args) : args }
  } catch {
    return null
  }
}
