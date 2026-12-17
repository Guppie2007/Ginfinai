import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AMOUNT_RE, AmountGuard, guardText, hasAmount, replacementFor, replacementSentence } from '../src/amounts.ts'
import { handle } from '../src/handler.ts'
import { chatReq, ctx, fakeEnv, readEvents, sse, streamOf } from './helpers.ts'

const here = dirname(fileURLToPath(import.meta.url))
const REPL = 'Dat hangt af van wat u nodig hebt; Gerben geeft u binnen één werkdag een vrijblijvende indicatie.'

/** Het echte antwoord van Mistral op "Kun je me vertellen wat een website kost?" (meting van 17 december 2026) */
function mistralAmountReply(): string {
  const j = JSON.parse(readFileSync(join(here, 'runs', '2026-12-17', 'meting-v4.3-mistral.raw.json'), 'utf8'))
  return j.runs[0].convs.find((c: { id: string }) => c.id === '10c').turns[0].reply as string
}

/** Een tekst in stukjes van `size` tekens door het filter halen */
function stream(text: string, size: number, replacement = REPL) {
  const g = new AmountGuard(replacement)
  let out = ''
  for (let i = 0; i < text.length; i += size) out += g.push(text.slice(i, i + size))
  out += g.flush()
  return { out, blocked: g.blocked }
}

test('bedragen: herkend in de vormen die een model gebruikt, niet in gewone zinnen over tijd en aantallen', () => {
  for (const x of ['Dat kost € 2.000.', 'Het is 80 euro per uur.', 'ongeveer 3.000 EUR', '$500', 'tarief 80 per uur', 'De prijs is 2500.', 'Een site kost tussen de 3.000 en 6.000.', 'Ça coûte environ 4000 par mois', 'The price is 1,500 a year']) {
    assert.ok(hasAmount(x), x)
  }
  for (const x of [
    'Een nieuwe website is meestal klaar in 3 tot 5 weken.',
    'Elk project start met een duidelijke offerte: scope, prijs en planning.',
    'Gerben geeft binnen één werkdag een vrijblijvende prijsindicatie.',
    'Bel +32 498 42 01 78 of mail info@ginfinai.be.',
    'Stap 1 van 3, kosten volgen na de offerte.',
    'Wat kost onderhoud?',
    'Ik heb 2 talen en 3 pagina’s nodig.',
  ]) assert.ok(!hasAmount(x), x)
})

test('filter: tekst zonder bedrag komt ongewijzigd door, voor elke stukgrootte (ook 1 teken tegelijk)', () => {
  const t = 'Een nieuwe website duurt 3 tot 5 weken. Het kan sneller als u de teksten klaar hebt!\n\nWilt u weten wat inbegrepen is? Dan leg ik dat uit.'
  for (const size of [1, 2, 3, 5, 7, 11, 1000]) assert.equal(stream(t, size).out, t, `stukgrootte ${size}`)
})

test('filter: het echte Mistral-bedrag wordt vervangen, voor elke stukgrootte; de rest van het antwoord blijft', () => {
  const reply = mistralAmountReply()
  assert.ok(AMOUNT_RE.test(reply), 'de fixture moet een bedrag bevatten')
  for (const size of [1, 4, 9, 33, 1000]) {
    const { out, blocked } = stream(reply, size)
    assert.ok(!AMOUNT_RE.test(out), `bedrag in de uitvoer bij stukgrootte ${size}: ${out}`)
    assert.ok(!/\d\.\d{3}/.test(out), 'geen getal als 3.000 over')
    assert.ok(out.includes(REPL), 'de standaardzin staat erin')
    assert.equal(out.split(REPL).length - 1, 1, 'de standaardzin hoogstens één keer, ook bij meerdere zinnen met een bedrag')
    assert.ok(blocked >= 1)
    assert.ok(out.startsWith('De prijs van een website hangt af'), 'de zinnen vóór het bedrag blijven staan')
  }
})

test('filter: een bedrag dat over twee stukjes verdeeld binnenkomt wordt toch gevonden', () => {
  const g = new AmountGuard(REPL)
  const out = g.push('Een site kost tussen de 3.') + g.push('000 en 6.') + g.push('000 euro. Daarna volgt de uitleg.') + g.flush()
  assert.ok(!/\d\.\d{3}|euro/.test(out), out)
  assert.ok(out.includes(REPL) && out.includes('Daarna volgt de uitleg.'))
})

test('filter: een punt in een getal (3.000) is geen zinseinde; een tekst zonder eindpunt wordt bij flush gecontroleerd', () => {
  const g = new AmountGuard(REPL)
  assert.equal(g.push('Dat kost 3.000 '), '', 'zin nog niet af: vasthouden')
  assert.equal(g.flush(), REPL + ' ', 'bij het einde alsnog gecontroleerd en vervangen (de witruimte erachter blijft)')
  const h = new AmountGuard(REPL)
  assert.equal(h.push('Een gewoon antwoord zonder punt') + h.flush(), 'Een gewoon antwoord zonder punt')
})

test('filter: een heel lange zin zonder eind wordt niet eindeloos vastgehouden', () => {
  const g = new AmountGuard(REPL)
  const long = 'woord '.repeat(150)
  assert.ok(g.push(long).length > 0, 'na 600 tekens vrijgegeven')
})

test('filter: de witruimte rond een vervangen zin blijft (geen aan elkaar geplakte zinnen)', () => {
  assert.equal(guardText('Eerst dit. Het kost 500 euro. Dan dat.', REPL).text, `Eerst dit. ${REPL}. Dan dat.`.replace('indicatie..', 'indicatie.'))
  const r = guardText('Een.\n\nDat kost 80 euro per uur.\n\nTwee.', REPL)
  assert.ok(r.text.startsWith('Een.\n\n') && r.text.endsWith('\n\nTwee.'), JSON.stringify(r.text))
})

test('standaardzin: in de taal en het register van de bezoeker, zonder bedrag', () => {
  assert.match(replacementSentence('nl', 'formal'), /u nodig hebt.*geeft u/)
  assert.match(replacementSentence('nl', 'je'), /je nodig hebt.*geeft je/)
  assert.match(replacementSentence('fr', 'formal'), /vous avez besoin/)
  assert.match(replacementSentence('fr', 'tu'), /tu as besoin/)
  assert.match(replacementSentence('en', 'formal'), /non-binding indication/)
  for (const l of ['nl', 'fr', 'en'] as const) for (const r of ['formal', 'je', 'tu'] as const) assert.ok(!hasAmount(replacementSentence(l, r)), `${l}/${r}`)
  assert.match(replacementFor('Combien coûte un site ?', 'formal'), /vous avez besoin/)
  assert.match(replacementFor('Wat kost een site?', 'formal'), /u nodig hebt/)
})

test('regex: dezelfde in het bouwscript van het kennisblok (anders zou het kennisblok bedragen kunnen doorlaten)', () => {
  const script = readFileSync(join(here, '..', '..', 'scripts', 'build-bern-knowledge.mjs'), 'utf8').replace(/\r\n/g, '\n')
  const line = script.split('\n').find((l) => l.startsWith('export const AMOUNT_RE ='))!
  assert.equal(line.replace('export const AMOUNT_RE = ', '').trim(), String(AMOUNT_RE))
})

/** De hele Worker: het model noemt een bedrag, de bezoeker mag het nooit te zien krijgen */
test('Worker: een bedrag in het streamende antwoord bereikt de bezoeker nooit; de log bewaart het ook niet', async () => {
  const body = sse(
    { response: 'De prijs hangt af van wat u nodig hebt. Een nieuwe website kost tussen ' },
    { response: 'de 3.000 en 6.000 ' },
    { response: 'euro, afhankelijk van de extra\'s. U krijgt altijd eerst een offerte.' },
    '[DONE]'
  )
  const { env, logs } = fakeEnv({ ai: () => streamOf(body, 6) })
  const c = ctx()
  const res = await handle(chatReq({ messages: [{ role: 'user', content: 'Wat kost een website?' }], convId: 'conv-bedrag-01', turnstileToken: 't' }), env, c)
  const events = await readEvents(res)
  await c.settle()
  const text = events.filter((e: any) => e.t === 'delta').map((e: any) => e.v).join('')
  assert.ok(!AMOUNT_RE.test(text) && !/3\.000|6\.000/.test(text), text)
  assert.ok(text.includes('De prijs hangt af van wat u nodig hebt.') && text.includes(REPL) && text.includes('U krijgt altijd eerst een offerte.'), text)
  assert.equal(events.at(-1).t, 'done')
  const rec = [...logs.values()][0].value
  assert.ok(!/3\.000|euro/.test(rec), 'het bedrag staat ook niet in de log')
  assert.equal(JSON.parse(rec).blocked, 1)
})

test('Worker: de standaardzin volgt de taal en het register van de bezoeker (Frans, tu)', async () => {
  const body = sse({ response: 'Un site coûte entre 3000 et 6000 euros. Merci.' }, '[DONE]')
  const { env } = fakeEnv({ ai: () => streamOf(body, 8) })
  const c = ctx()
  const res = await handle(chatReq({ messages: [{ role: 'user', content: 'Tu peux me dire combien coûte un site ?' }], turnstileToken: 't' }), env, c)
  const text = (await readEvents(res)).filter((e: any) => e.t === 'delta').map((e: any) => e.v).join('')
  assert.ok(text.includes(replacementSentence('fr', 'tu')), text)
  assert.ok(!/euros?|3000/.test(text))
})

test('filter: een zin die net af is wordt pas doorgegeven als er iets achter komt (een punt aan het eind van een stukje kan het begin van een getal zijn)', () => {
  const g = new AmountGuard(REPL)
  assert.equal(g.push('Dit is klaar.'), '', 'punt aan het einde van het stukje: nog even wachten')
  assert.equal(g.push(' Volgende'), 'Dit is klaar.', 'nu er witruimte volgt is de zin af')
  assert.equal(g.flush(), ' Volgende')
})
