/**
 * Persoonsgegevens vervangen door [verwijderd] vóór een gesprek bewaard wordt (SPEC §8):
 * e-mailadressen, telefoonnummers, IBAN, rijksregisternummers en de namen uit send_lead.
 * Bewust ruim: liever te veel dan te weinig weggehaald.
 */

const TAG = '[verwijderd]'
const EMAIL = /[^\s@<>()[\]]+@[^\s@<>()[\]]+\.[^\s@<>()[\]]{2,}/g
const IBAN = /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){3,7}(?:[ -]?[A-Z0-9]{1,3})?\b/gi
const RRN = /(?<![\d])\d{2}[. -]?\d{2}[. -]?\d{2}[- .]\d{3}[. -]?\d{2}(?![\d])/g
const PHONE = /(?<![\w])(?:\+|00)?\d[\d\s().\/-]{6,}\d(?![\w])/g
const DATE = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function redact(text: string, names: string[] = []): string {
  let out = text.replace(EMAIL, TAG).replace(IBAN, TAG).replace(RRN, TAG)
  out = out.replace(PHONE, (m) => (m.replace(/\D/g, '').length >= 8 && !DATE.test(m.trim()) ? TAG : m))
  const tokens = [...new Set(names.flatMap((n) => [n.trim(), ...n.split(/\s+/)]).filter((t) => t.length >= 2))].sort((a, b) => b.length - a.length)
  for (const t of tokens) out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(t)}(?![\\p{L}\\p{N}])`, 'giu'), TAG)
  return out
}
