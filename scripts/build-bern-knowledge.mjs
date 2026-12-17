#!/usr/bin/env node
/**
 * Genereert het kennisblok van Bern uit de vertaalbestanden van de site (SPEC §6):
 *   public/locales/nl/home.json  ->  bern/src/knowledge.generated.ts
 *
 * Zo noemt Bern nooit andere diensten, doorlooptijden of afspraken dan de site.
 * Het script FAALT als er een bedrag of uurtarief in het blok terechtkomt (harde regel: nergens bedragen).
 * `contact.budgets` (de budgetchips van het formulier) wordt bewust nooit meegenomen.
 *
 * Gebruik: node scripts/build-bern-knowledge.mjs   (of: npm run bern:knowledge)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'bern', 'src', 'knowledge.generated.ts')
const nl = JSON.parse(readFileSync(join(root, 'public/locales/nl/home.json'), 'utf8'))
const site = await import(pathToFileURL(join(root, 'components/site.ts')).href)
const { naarJeVorm, heeftUVorm, jeVormWaarschuwingen } = await import(pathToFileURL(join(root, 'bern/src/jevorm.ts')).href)

/** Eenvoudige HTML (<em>) uit de vertalingen halen */
const plain = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
const list = (a) => (Array.isArray(a) ? a : [])

/** Bedragen of tarieven. Houd gelijk met AMOUNT_RE in bern/src/amounts.ts (een test bewaakt dat). */
export const AMOUNT_RE = /€|\beuros?\b|\beur\b|\$|\bUSD\b|\d\s*(?:per|\/)\s*(?:uur|u|hour|h|heure)\b|(?:tarief|rate)[^\n\d]{0,12}\d|\b(?:kost|kosten|kostte|prijs|prijzen|cost|costs|price|prices|coûte|coûtent|prix)\b[^\n\d]{0,40}\d[\d.,]{2,}/i

const lines = []
const add = (...l) => lines.push(...l)

add('SITE EN OVER GERBEN', plain(nl.hero.lead), ...list(nl.facts).map((f) => `- ${plain(f)}`), plain(nl.about.p1), plain(nl.about.p2), plain(nl.about.bern), '')

add('DIENSTEN (zoals op de site; elk project krijgt een offerte, nergens bedragen)', plain(nl.services.intro), '')
const services = {}
const section = (kind, title, intro) => {
  add(`${title}: ${plain(intro)}`)
  for (const s of list(nl.services[kind])) {
    services[s.id] = plain(s.title)
    add(`- [${s.id}] ${plain(s.title)}${s.example ? ' (voorbeeld op de site)' : ''} · doorlooptijd: ${plain(s.lead)}. ${plain(s.desc)} Inbegrepen: ${list(s.points).map(plain).join('; ')}.`)
  }
  add('')
}
section('web', 'WEB', nl.services.webIntro)
section('ai', 'AI', nl.services.aiIntro)
add('Elk AI-project begint met een gratis haalbaarheidsgesprek; pas daarna volgen offerte en planning.', '')

add('AANPAK')
list(nl.approach.steps).forEach((s, i) => add(`${i + 1}. ${plain(s.title)}: ${plain(s.text)}`))
add('')

add('WERK OP DE SITE')
for (const w of list(nl.work.items)) add(`- ${plain(w.title)} (${plain(w.tag)}): ${plain(w.desc)}${w.result ? ' ' + plain(w.result) : ''}`)
add('')

add('REGIO, TALEN EN CONTACT', 'Heel België, online of ter plaatse (thuisbasis Ternat). Talen: Nederlands, Engels en Frans. Bedrijf: GinfinAI BV.')
add(`E-mail: ${site.EMAIL_ADDRESS}`, `Telefoon en WhatsApp: ${site.PHONE_DISPLAY}`, 'Of via het contactformulier op de site (sectie Contact).', '')

add('SNELLE AANVRAAG (dezelfde vragen die het contactformulier stelt; stel ze natuurlijk, één per beurt)')
const it = nl.contact.intake
for (const id of ['need', 'languages', 'extras', 'hosting', 'timing']) {
  add(`- ${plain(it[id].legend)} ${Object.values(it[id].options).map(plain).join(' / ')}`)
}
add(`Onderwerpen van het formulier: ${list(nl.contact.subjects).map(plain).join(', ')}.`)
add(`Na een aanvraag: ${plain(it.result.indication)} ${plain(it.result.ai)}`, '')

const knowledge = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()

const hit = knowledge.match(AMOUNT_RE)
if (hit) {
  const ctx = knowledge.slice(Math.max(0, hit.index - 60), hit.index + 60).replace(/\n/g, ' ')
  console.error(`FOUT: het kennisblok bevat een bedrag of tarief ("${hit[0]}"): …${ctx}…\nBern mag nergens bedragen kennen. Pas de vertaalbestanden aan of sluit die tekst uit.`)
  process.exit(1)
}

// Dezelfde tekst in de je-vorm, voor bezoekers die zelf "je/jij" schrijven (bern/src/jevorm.ts). Faalt als er een u-vorm overblijft; verbuigingen die de
// regels niet kennen worden getoond (en door een test als fout gezien).
const knowledgeJe = naarJeVorm(knowledge)
if (heeftUVorm(knowledgeJe)) {
  console.error('FOUT: na de omzetting naar de je-vorm staat er nog "u" of "uw" in het kennisblok. Pas bern/src/jevorm.ts aan.')
  process.exit(1)
}
const waarschuwingen = jeVormWaarschuwingen(knowledgeJe)
if (waarschuwingen.length) console.warn(`WAARSCHUWING: mogelijk onbekende omgekeerde werkwoordsvorm in de je-vorm van het kennisblok:\n  ${waarschuwingen.join('\n  ')}`)

mkdirSync(dirname(out), { recursive: true })
writeFileSync(
  out,
  `// AUTOMATISCH GEGENEREERD door scripts/build-bern-knowledge.mjs uit public/locales/nl/home.json. Niet met de hand aanpassen.\n` +
    `export const KNOWLEDGE = ${JSON.stringify(knowledge)}\n\n` +
    `/** Hetzelfde kennisblok in de je-vorm (voor bezoekers die "je/jij" schrijven), gegenereerd met bern/src/jevorm.ts */\n` +
    `export const KNOWLEDGE_JE = ${JSON.stringify(knowledgeJe)}\n\n` +
    `/** Diensten van de site: id -> titel (voor de onderwerpregel van de mail) */\n` +
    `export const SERVICE_TITLES: Record<string, string> = ${JSON.stringify(services)}\n`
)
console.log(`Kennisblok (u-vorm en je-vorm): ${knowledge.length} tekens, ${Object.keys(services).length} diensten -> ${out.replace(root, '.')}`)
