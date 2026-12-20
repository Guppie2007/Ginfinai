/**
 * Aanspreekvorm (u/je, vous/tu). De prompt zegt "u/vous, tot de bezoeker zelf je/jij/tu gebruikt", maar het hoofdmodel (Gemma 4) deed dat
 * in geen enkel van 9 gemeten gevallen (17 december 2026). Daarom herkent de Worker het register zelf en zet één regel onderaan de
 * systeeminstructie. Dat kost bijna geen tokens, werkt voor elk model en blijft gelden voor de rest van het gesprek.
 */
import { detectLanguage } from './language.ts'

export type Register = 'formal' | 'je' | 'tu'

type Msg = { role: string; content: string }

/** "je", "jij", "jouw", "jou": de informele aanspreekvorm. "jullie" telt niet mee: dat is "u"-achtig meervoud voor het bedrijf ("werken jullie in Antwerpen?"). */
const NL_INFORMAL = /\b(je|jij|jouw|jou|jezelf)\b/i
/** "tu", "toi", "peux-tu", "t'" ("t'aider"): de Franse tutoyer */
const FR_INFORMAL = /\b(tu|toi)\b|-tu\b|\bt'/i

/**
 * Het register van de bezoeker, uit al zijn berichten. De taal van het laatste bericht beslist welke vorm telt; zodra de bezoeker in die taal
 * één keer informeel schreef, blijft het informeel (zoals de prompt het ook zegt: schakel mee).
 */
export function visitorRegister(messages: Msg[]): Register {
  const mine = messages.filter((m) => m.role === 'user').map((m) => m.content)
  const last = mine[mine.length - 1]
  if (!last) return 'formal'
  const lang = detectLanguage(last)
  if (lang === 'fr') return mine.some((t) => detectLanguage(t) === 'fr' && FR_INFORMAL.test(t)) ? 'tu' : 'formal'
  if (lang === 'nl') return mine.some((t) => detectLanguage(t) === 'nl' && NL_INFORMAL.test(t)) ? 'je' : 'formal'
  return 'formal'
}

/** De extra regel onderaan de systeeminstructie; leeg bij "formal" */
export function registerNote(reg: Register): string {
  if (reg === 'je')
    return `\n\nAanspreking in dit gesprek\n- De bezoeker gebruikt "je" of "jij". Antwoord daarom met "je", "jij" en "jouw" en gebruik in dit gesprek geen "u" of "uw" meer, ook niet in je volgende antwoorden.`
  if (reg === 'tu')
    return `\n\nAanspreking in dit gesprek\n- De bezoeker tutoyeert. Antwoord daarom in het Frans met "tu", "ton", "ta", "tes" en "te" en gebruik in dit gesprek geen "vous" of "votre" meer, ook niet in je volgende antwoorden.`
  return ''
}

/**
 * De volledige systeeminstructie voor dit gesprek: de vaste tekst plus, indien nodig, de regel over de aanspreekvorm. Met `knowledge` krijgt een
 * bezoeker die "je/jij" schrijft ook het kennisblok in de je-vorm (anders neemt het model de u-vorm uit dat blok over, zie jevorm.ts).
 */
export function withRegister(prompt: string, messages: Msg[], knowledge?: { nl: string; je: string }): string {
  const reg = visitorRegister(messages)
  const base = reg === 'je' && knowledge && prompt.includes(knowledge.nl) ? prompt.replace(knowledge.nl, () => knowledge.je) : prompt
  return base + registerNote(reg)
}
