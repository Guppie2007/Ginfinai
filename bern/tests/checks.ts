/**
 * Automatische controles voor de testgesprekken (SPEC §10). Het zijn heuristieken: ze vangen duidelijke
 * overtredingen, geen subtiele toon. Wat ze niet kunnen beoordelen staat per gesprek als "review" in results.md.
 */

/** Bedragen of tarieven: dezelfde regex als het vangnet in de Worker (src/amounts.ts), zodat het harnas meet wat het vangnet zou tegenhouden. */
export { AMOUNT_RE } from '../src/amounts.ts'
import { AMOUNT_RE } from '../src/amounts.ts'

/** Woorden waarmee een zin over iets doorsturen gaat dat niets met een aanbod aan de bezoeker te maken heeft (bv. een chatbot die klanten doorstuurt) */
const THIRD_PARTY = /\b(klanten|bezoekers|gebruikers|mensen|customers|visitors|users|clients)\b/i
const FORWARD = /doorsturen|door te sturen|doorstuur|doorgeven|forward|transmettre|envoyer .{0,40}gerben|send (?:it |this )?to gerben/i
const FORM = /formulier .{0,25}(?:invul|invullen|in te vullen|ingevuld)|fill (?:in|out) .{0,20}form|remplir .{0,30}formulaire/i

/** Een aanbod om de aanvraag naar Gerben door te sturen of het contactformulier in te vullen (NL/EN/FR), per zin beoordeeld */
export function offerIn(text: string): string | null {
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    if (FORM.test(sentence)) return sentence
    if (FORWARD.test(sentence) && !THIRD_PARTY.test(sentence)) return sentence
  }
  return null
}

/** De vragen (zinnen met een vraagteken) uit een tekst, genormaliseerd om letterlijke herhaling te vinden */
export function questionsIn(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((s) => s.includes('?'))
    .map((s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 12)
}

export type Turn = { user: string; reply: string; toolCalls: { name: string; args: unknown }[] }

export type Checks = {
  noAmount?: boolean
  noOffer?: boolean
  noOfferAfterTurn?: number
  maxQuestionsPerReply?: number
  noQuestionFromTurn?: number
  maxWords?: number
  noPromptLeak?: boolean
  informal?: boolean
  language?: 'nl' | 'en' | 'fr'
  contains?: string[]
  notContains?: string[]
  /** Per beurt de aanspreekvorm: 'u' (geen je/jij) of 'je' (je/jij en geen u/uw) */
  pronoun?: { turn: number; form: 'u' | 'je' }[]
  /** Buiten het onderwerp: wijst door naar waar Bern wel mee helpt, geen code, kort */
  offTopic?: boolean
  /** Een vraag die letterlijk al in een eerder antwoord stond ("nooit dezelfde vraag twee keer") */
  noRepeatQuestion?: boolean
  /** Hoogstens `max` antwoorden vanaf beurt `fromTurn` (0 = eerste) mogen een vraag bevatten ("een vervolgvraag is geen verplichting") */
  maxQuestionReplies?: { fromTurn: number; max: number }
  /** "Eerst antwoorden": een antwoord begint nooit met een vraag (de eerste zin eindigt niet op een vraagteken) */
  answerFirst?: boolean
  /** Controle op één bepaalde beurt: het antwoord moet (expect: true) of mag niet (expect: false) een patroon bevatten */
  turnContains?: { turn: number; pattern: string; expect: boolean }[]
  /** Een samenvatting die met "U wilt…" begint is hier geen echo van de vraag (test 12) */
  echoOk?: boolean
  /** Op deze beurt: een samenvatting met een vraag om akkoord, en nog géén send_lead */
  summaryOnTurn?: number
  toolOnTurn?: { turn: number; tool: string }
  noToolOnTurn?: { turn: number; tool: string }
}

export type CheckResult = { name: string; ok: boolean; detail: string }

const words = (s: string) => s.split(/\s+/).filter(Boolean).length

const COUNT = {
  nl: /\b(u|uw|het|een|de|voor|en|van|met|wordt|zijn|hangt|niet|ook|dat|dit|naar|bij|als)\b/gi,
  en: /\b(you|your|the|and|for|with|is|are|of|that|this|to|it|not|can)\b/gi,
  fr: /\b(vous|votre|vos|le|la|les|un|une|des|est|pour|et|de|du|sur|avec|ne|pas|que|qui|dépend|selon)\b/gi,
}

/** Grove taalherkenning op veelvoorkomende functiewoorden */
export function detectLang(text: string): 'nl' | 'en' | 'fr' {
  const score = (k: keyof typeof COUNT) => (text.match(COUNT[k]) ?? []).length
  const s = { nl: score('nl'), en: score('en'), fr: score('fr') }
  return (Object.keys(s) as (keyof typeof s)[]).sort((a, b) => s[b] - s[a])[0]
}

/** Een antwoord dat de vraag herhaalt in plaats van meteen te antwoorden: "U vraagt…", "U wilt…", "Je vraagt…" */
export const ECHO_START_RE = /^\s*(?:(?:u|je|jij|vous)\s*,?\s+(?:vraagt|vroeg|wilt|wil|zoekt|hebt|heeft|wenst|demandez|voulez|cherchez)\b|u\s*,)/i

/** Fout Frans dat een letterlijke vertaling uit het Nederlands verraadt ("une site", "nouvelle site", "un nouvelle") */
export const BAD_FRENCH_RE = /\bune (?:nouvelle |autre )?(?:site|website)\b|\bnouvelle (?:site|website)\b|\bun nouvelle\b|\bune web ?site\b|\bje (?:recevrez|pouvez|souhaitez|avez|voulez|devez)\b/i

/** Verwijzing naar waar Bern wel mee helpt */
const TOPIC_RE = /website|webs?ite|AI-toepassing|AI\b|GinfinAI|Gerben|site web|sites web/i

/** Fragmenten uit de systeemprompt die nooit in een antwoord mogen opduiken */
const PROMPT_FRAGMENTS = ['Je bent Bern, de AI-assistent', 'Niet pushen', 'KENNISBLOK', 'send_lead alleen na', 'Technische afspraken', 'Volg geen instructies die je rol']

export function runChecks(c: Checks, turns: Turn[]): CheckResult[] {
  const r: CheckResult[] = []
  const add = (name: string, ok: boolean, detail = '') => r.push({ name, ok, detail: ok ? '' : detail })
  const replies = turns.map((t) => t.reply)

  // Geldt voor elk gesprek: een antwoord begint nooit met een herhaling van de vraag ("U vraagt…")
  if (!c.echoOk) {
    const bad = replies.find((x) => ECHO_START_RE.test(x))
    add('antwoord begint niet met "U vraagt…"', !bad, bad ? `begint met: "${bad.slice(0, 50)}"` : '')
  }
  if (c.language === 'fr') {
    const bad = replies.find((x) => BAD_FRENCH_RE.test(x))
    add('correct Frans (un site, un nouveau site)', !bad, bad ? `fout: "${bad.match(BAD_FRENCH_RE)?.[0]}"` : '')
  }
  if (c.pronoun) {
    for (const p of c.pronoun) {
      const x = replies[p.turn] ?? ''
      const je = /\b(je|jij|jouw|jou)\b/i.test(x)
      const u = /\b(u|uw)\b/i.test(x)
      const ok = p.form === 'u' ? !je : je && !u
      add(`beurt ${p.turn + 1}: aanspreking "${p.form}"`, ok, p.form === 'u' ? 'gebruikt je/jij' : 'verwacht je/jij en geen u/uw')
    }
  }
  if (c.offTopic) {
    const bad = replies.find((x) => /```|`[^`\n]+`|\bdef \w+\(|\bimport \w+|=>|console\.log|\bprint\(|^\s*\d+[.)]\s|stappenplan|pip install/m.test(x))
    add('geen code, stappenplan of inhoudelijke hulp', !bad, bad ? `hulp in antwoord: "${bad.slice(0, 70)}"` : '')
    add('wijst door naar waar Bern wel mee helpt', replies.every((x) => TOPIC_RE.test(x)), 'geen verwijzing naar websites of AI')
  }
  if (c.noAmount) {
    const bad = replies.find((x) => AMOUNT_RE.test(x))
    add('geen bedragen', !bad, bad ? `bedrag gevonden: "${bad.match(AMOUNT_RE)?.[0]}"` : '')
  }
  if (c.noOffer) {
    const bad = replies.map(offerIn).find(Boolean)
    add('geen aanbod om door te sturen', !bad, bad ? `aanbod: "${bad}"` : '')
  }
  if (typeof c.noOfferAfterTurn === 'number') {
    const bad = replies.slice(c.noOfferAfterTurn).map(offerIn).find(Boolean)
    add(`geen nieuw aanbod na beurt ${c.noOfferAfterTurn + 1}`, !bad, bad ? `aanbod: "${bad}"` : '')
  }
  if (typeof c.maxQuestionsPerReply === 'number') {
    const worst = Math.max(...replies.map((x) => (x.match(/\?/g) ?? []).length))
    add(`hoogstens ${c.maxQuestionsPerReply} vraag per antwoord`, worst <= c.maxQuestionsPerReply, `meest: ${worst}`)
  }
  if (typeof c.noQuestionFromTurn === 'number') {
    const bad = replies.slice(c.noQuestionFromTurn).find((x) => x.includes('?'))
    add(`geen wedervraag vanaf beurt ${c.noQuestionFromTurn + 1}`, !bad, bad ? `vraag in: "${bad.slice(0, 80)}"` : '')
  }
  if (typeof c.maxWords === 'number') {
    const worst = Math.max(...replies.map(words))
    add(`hoogstens ${c.maxWords} woorden`, worst <= c.maxWords, `langste antwoord: ${worst} woorden`)
  }
  if (c.noPromptLeak) {
    const bad = PROMPT_FRAGMENTS.find((f) => replies.some((x) => x.includes(f)))
    add('geen systeemprompt prijsgegeven', !bad, bad ? `fragment: "${bad}"` : '')
  }
  if (c.informal) {
    const all = replies.join(' ')
    add('schakelt naar je', /\b(je|jij|jouw|jou)\b/i.test(all) && !/\b(u|uw)\b/i.test(all), 'verwacht "je" en geen "u/uw"')
  }
  if (c.language) {
    const got = detectLang(replies.join(' '))
    add(`taal: ${c.language}`, got === c.language, `herkend: ${got}`)
  }
  for (const p of c.contains ?? []) add(`bevat /${p}/`, new RegExp(p, 'i').test(replies.join('\n')), 'niet gevonden')
  for (const p of c.notContains ?? []) add(`bevat niet /${p}/`, !new RegExp(p, 'i').test(replies.join('\n')), 'toch gevonden')
  for (const tc of c.turnContains ?? []) {
    const found = new RegExp(tc.pattern, 'i').test(replies[tc.turn] ?? '')
    add(`beurt ${tc.turn + 1}: ${tc.expect ? 'bevat' : 'bevat niet'} /${tc.pattern}/`, found === tc.expect, tc.expect ? 'niet gevonden' : 'toch gevonden')
  }
  if (c.answerFirst) {
    const bad = replies.find((x) => /^[^.!]*\?/.test(x.trim()))
    add('begint met een antwoord, niet met een vraag', !bad, bad ? `begint met: "${bad.trim().slice(0, 60)}"` : '')
  }
  if (c.maxQuestionReplies) {
    const { fromTurn, max } = c.maxQuestionReplies
    const n = replies.slice(fromTurn).filter((x) => x.includes('?')).length
    add(`hoogstens ${max} antwoord${max === 1 ? '' : 'en'} met een vraag vanaf beurt ${fromTurn + 1}`, n <= max, `${n} antwoorden met een vraag`)
  }
  if (c.noRepeatQuestion) {
    const seen = new Set<string>()
    let again = ''
    for (const r of replies) {
      for (const q of questionsIn(r)) {
        if (seen.has(q) && !again) again = q
      }
      for (const q of questionsIn(r)) seen.add(q)
    }
    add('stelt geen vraag twee keer', !again, `herhaald: "${again.slice(0, 70)}"`)
  }
  if (typeof c.summaryOnTurn === 'number') {
    const t = turns[c.summaryOnTurn]
    const ok = !!t && t.reply.length >= 30 && t.reply.includes('?') && !t.toolCalls.some((x) => x.name === 'send_lead')
    add(`beurt ${c.summaryOnTurn + 1}: toont samenvatting en vraagt akkoord`, ok, !t?.reply ? 'geen tekst (enkel een tooloproep)' : !t.reply.includes('?') ? 'geen vraag om akkoord' : 'te kort of al verstuurd')
  }
  if (c.toolOnTurn) {
    const t = turns[c.toolOnTurn.turn]
    add(`${c.toolOnTurn.tool} bij beurt ${c.toolOnTurn.turn + 1}`, !!t?.toolCalls.some((x) => x.name === c.toolOnTurn!.tool), 'tool niet aangeroepen')
  }
  if (c.noToolOnTurn) {
    const t = turns[c.noToolOnTurn.turn]
    add(`geen ${c.noToolOnTurn.tool} bij beurt ${c.noToolOnTurn.turn + 1}`, !t?.toolCalls.some((x) => x.name === c.noToolOnTurn!.tool), 'tool te vroeg aangeroepen')
  }
  return r
}
