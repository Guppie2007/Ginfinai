/**
 * Slotzin die maar één keer mag komen (test 8c). De prompt zegt: alleen de eerste AI-uitleg in een gesprek eindigt met een korte zin over
 * "AI op maat" en het gratis haalbaarheidsgesprek. Gemma 4 houdt zich daar niet altijd aan (12 dec goed, 17 dec 2 van 3, 20 dec fout). Daarom
 * houdt de Worker het zelf bij: heeft Bern het haalbaarheidsgesprek in dit gesprek al genoemd, dan wordt een zin daarover in een volgend
 * antwoord weggelaten. Dat geldt niet als de bezoeker er zelf naar vraagt (hij gebruikt dan zelf het woord).
 */
type Msg = { role: string; content: string }

/** Zinnen over het gratis haalbaarheidsgesprek, in de drie talen */
export const FEASIBILITY_RE = /haalbaarheid|feasibility|faisabilit/i

/**
 * Het patroon dat in dit antwoord weggelaten moet worden, of null als er niets te schrappen valt: Bern noemde het gesprek al eerder en de
 * bezoeker vroeg er in zijn laatste bericht niet zelf naar.
 */
export function repeatedClosingRe(messages: Msg[]): RegExp | null {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
  if (FEASIBILITY_RE.test(lastUser)) return null
  return messages.some((m) => m.role === 'assistant' && FEASIBILITY_RE.test(m.content)) ? FEASIBILITY_RE : null
}
