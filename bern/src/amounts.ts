/**
 * Vangnet tegen bedragen (harde regel: nergens bedragen of uurtarieven). De prompt vraagt dat al, maar een model kan het toch doen: op 17 december
 * 2026 noemde Mistral (het reservemodel) één keer een prijsrange ("tussen 3.000 en 6.000 euro"), 1 keer in 97 antwoorden. Dit filter controleert het
 * antwoord zin voor zin voordat het naar de bezoeker gaat; een zin met een bedrag wordt vervangen door de standaardzin over de offerte.
 *
 * Het filter werkt op een stroom: een zin wordt pas doorgegeven als hij af is (punt, vraagteken, uitroepteken of regeleinde), zodat een bedrag dat over
 * twee stukjes verdeeld binnenkomt ook gevonden wordt. De vertraging is hoogstens de duur van één zin.
 */
import { detectLanguage, type Lang } from './language.ts'
import type { Register } from './register.ts'

/**
 * Bedragen of tarieven: valuta, "per uur", "tarief 80", of een prijswoord gevolgd (binnen 40 tekens) door een getal van minstens drie tekens
 * ("kost tussen de 3.000"). Houd gelijk met AMOUNT_RE in scripts/build-bern-knowledge.mjs (een test bewaakt dat).
 */
export const AMOUNT_RE =
  /€|\beuros?\b|\beur\b|\$|\bUSD\b|\d\s*(?:per|\/)\s*(?:uur|u|hour|h|heure)\b|(?:tarief|rate)[^\n\d]{0,12}\d|\b(?:kost|kosten|kostte|prijs|prijzen|cost|costs|price|prices|coûte|coûtent|prix)\b[^\n\d]{0,40}\d[\d.,]{2,}/i

/** De standaardzin, in de taal en het register van de bezoeker */
export function replacementSentence(lang: Lang, reg: Register): string {
  if (lang === 'fr')
    return reg === 'tu'
      ? 'Cela dépend de ce dont tu as besoin ; Gerben te donne sous un jour ouvrable une indication sans engagement.'
      : 'Cela dépend de ce dont vous avez besoin ; Gerben vous donne sous un jour ouvrable une indication sans engagement.'
  if (lang === 'en') return 'That depends on what you need; Gerben will give you a non-binding indication within one working day.'
  return reg === 'je'
    ? 'Dat hangt af van wat je nodig hebt; Gerben geeft je binnen één werkdag een vrijblijvende indicatie.'
    : 'Dat hangt af van wat u nodig hebt; Gerben geeft u binnen één werkdag een vrijblijvende indicatie.'
}

/** Einde van een zin: . ! ? (gevolgd door witruimte of het einde) of een regeleinde. "3.000" is dus geen zinseinde. */
const SENTENCE_END = /[.!?]+(?=\s)|\n/g
// Bewust zonder "of het einde van de tekst": een punt aan het eind van een stukje kan het begin van "6.000" zijn. Een zin die net af is,
// wordt dus pas doorgegeven zodra er iets achter komt (of bij flush()).

/** Een zin of tekst met een bedrag erin? */
export const hasAmount = (text: string) => AMOUNT_RE.test(text)

export class AmountGuard {
  private buffer = ''
  private replaced = false
  /** Aantal zinnen met een bedrag dat tot nu toe is tegengehouden (voor de log) */
  blocked = 0

  /** Aantal zinnen dat is weggelaten omdat de slotzin al eerder in het gesprek stond (closing.ts) */
  dropped = 0

  private readonly replacement: string
  private readonly dropRe: RegExp | null

  constructor(replacement: string, dropRe: RegExp | null = null) {
    this.replacement = replacement
    this.dropRe = dropRe
  }

  /** Stukje tekst erin, de tekst die al doorgegeven mag worden eruit (kan leeg zijn zolang een zin nog niet af is) */
  push(chunk: string): string {
    this.buffer += chunk
    let out = ''
    let last = 0
    SENTENCE_END.lastIndex = 0
    for (let m = SENTENCE_END.exec(this.buffer); m; m = SENTENCE_END.exec(this.buffer)) {
      const end = m.index + m[0].length
      out += this.check(this.buffer.slice(last, end))
      last = end
    }
    this.buffer = this.buffer.slice(last)
    // Een heel lange zin zonder eind niet eindeloos vasthouden
    if (this.buffer.length > 600) {
      out += this.check(this.buffer)
      this.buffer = ''
    }
    return out
  }

  /** Einde van het antwoord: de rest controleren en vrijgeven */
  flush(): string {
    const rest = this.buffer
    this.buffer = ''
    return rest ? this.check(rest) : ''
  }

  /** Een zin met een bedrag wordt één keer vervangen door de standaardzin en verder weggelaten (geen herhaling); de witruimte eromheen blijft */
  private check(sentence: string): string {
    if (this.dropRe && this.dropRe.test(sentence)) {
      this.dropped++
      return ""
    }
    if (!hasAmount(sentence)) return sentence
    this.blocked++
    const lead = /^\s*/.exec(sentence)![0]
    const tail = /\s*$/.exec(sentence)![0]
    if (this.replaced) return ''
    this.replaced = true
    return lead + this.replacement + tail
  }
}

/** Niet-gestreamde variant: een hele tekst in één keer controleren */
export function guardText(text: string, replacement: string): { text: string; blocked: number } {
  const g = new AmountGuard(replacement)
  const out = g.push(text) + g.flush()
  return { text: out, blocked: g.blocked }
}

/** De standaardzin voor dit gesprek, uit de taal van het laatste bericht van de bezoeker en zijn register */
export function replacementFor(lastVisitorText: string, reg: Register): string {
  return replacementSentence(detectLanguage(lastVisitorText), reg)
}
