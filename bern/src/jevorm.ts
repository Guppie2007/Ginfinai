/**
 * Het kennisblok in de je-vorm. Het kennisblok wordt bij de build uit de vertaalbestanden gegenereerd (zie scripts/build-bern-knowledge.mjs) en staat in
 * de u-vorm ("u krijgt", "uw site"). Het hoofdmodel (Gemma 4) nam die vorm over, ook als de bezoeker "je" schreef (0 van 5 gemeten gevallen, 17 december
 * 2026, ook met een regel in de systeeminstructie). Voor een bezoeker die "je/jij" schrijft gebruikt de Worker daarom een omgezette versie van het kennisblok.
 *
 * Gerichte regels in plaats van een algemene omzetting: Nederlands heeft verbuigingen (kunt u → kun je, heeft u → heb je) die je niet blind kunt omzetten.
 * De omzetting is getest op de echte tekst en bij de build controleert een vangnet (jeVormWaarschuwingen) op verbuigingen die de regels niet kennen.
 */

/** Persoonsvormen die vóór "u" staan (omgekeerde zinsvolgorde: "dan krijgt u") en bij "je" een andere vorm krijgen ("dan krijg je") */
const INVERTED: Record<string, string> = {
  krijgt: 'krijg',
  zoekt: 'zoek',
  ziet: 'zie',
  kijkt: 'kijk',
  beslist: 'beslis',
  gaat: 'ga',
  doet: 'doe',
  vindt: 'vind',
  wenst: 'wens',
  vraagt: 'vraag',
  wilt: 'wil',
  kunt: 'kun',
  hebt: 'heb',
  heeft: 'heb',
  bent: 'ben',
  zult: 'zul',
  moet: 'moet',
  mag: 'mag',
}

/** Voorzetsels waarna "u" benadrukt is en "jou" wordt ("de code is van u" → "van jou") */
const PREPOSITIONS = ['van', 'aan', 'bij', 'met', 'naar', 'voor', 'over', 'door', 'tegen', 'zonder', 'uit', 'op', 'om', 'na', 'tot', 'achter', 'onder']

/** Behoud een hoofdletter aan het begin: "U krijgt" → "Je krijgt" */
const keepCase = (from: string, to: string) => (from[0] === from[0].toUpperCase() && from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to)

const RE_INVERTED = new RegExp(`\\b(${Object.keys(INVERTED).join('|')})(\\s+)u\\b`, 'gi')
const RE_U_HEEFT = /\bu(\s+)heeft\b/gi
const RE_PREP_U = new RegExp(`\\b(${PREPOSITIONS.join('|')})(\\s+)u\\b`, 'gi')

export function naarJeVorm(text: string): string {
  return text
    .replace(RE_INVERTED, (_m, verb: string, space: string) => keepCase(verb, INVERTED[verb.toLowerCase()]) + space + 'je')
    .replace(RE_U_HEEFT, (m, space: string) => keepCase(m, 'je') + space + 'hebt')
    .replace(RE_PREP_U, (_m, prep: string, space: string) => prep + space + 'jou')
    .replace(/\buzelf\b/gi, (m) => keepCase(m, 'jezelf'))
    .replace(/\buw\b/gi, (m) => keepCase(m, 'je'))
    .replace(/\bu\b/gi, (m) => keepCase(m, 'je'))
}

/** Is er na de omzetting nog een u-vorm over? (hoort nooit) */
export const heeftUVorm = (text: string) => /\b(u|uw|uzelf)\b/i.test(text)

/** Woorden op -t die voor "je" mogen staan zonder dat het een onbekende omgekeerde werkwoordsvorm is ("dat je", "wat je", "niet je") */
const OK_BEFORE_JE = new Set(['dat', 'wat', 'met', 'tot', 'het', 'niet', 'omdat', 'zodat', 'mits', 'indien', 'ondanks', 'dit', 'bijvoorbeeld', 'zelfs', 'altijd', 'meestal', 'direct', 'meteen', 'vooraf', 'nooit', 'toch', 'dus', 'ook', 'zoals', 'wanneer', 'wat'])

/**
 * Plekken waar na de omzetting "<woord>t je" staat en het woord geen bekend voegwoord of bijwoord is: mogelijk een omgekeerde werkwoordsvorm die de regels
 * niet kennen ("bespreekt je" moet "bespreek je" zijn). De build laat dit zien; de test eist dat het er nul zijn op de echte tekst.
 */
export function jeVormWaarschuwingen(text: string): string[] {
  const out: string[] = []
  const re = /\b([a-zA-Zéëïöüè]+t)\s+je\b/g
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (OK_BEFORE_JE.has(m[1].toLowerCase())) continue
    out.push(text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20).replace(/\s+/g, ' '))
  }
  return out
}
