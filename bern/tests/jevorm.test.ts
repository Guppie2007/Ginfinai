import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KNOWLEDGE, KNOWLEDGE_JE } from '../src/knowledge.generated.ts'
import { buildSystemPrompt } from '../src/prompt.ts'
import { AMOUNT_RE } from '../src/amounts.ts'
import { heeftUVorm, jeVormWaarschuwingen, naarJeVorm } from '../src/jevorm.ts'
import { withRegister } from '../src/register.ts'
import { handle } from '../src/handler.ts'
import { chatReq, ctx, fakeEnv, readEvents, sse, streamOf } from './helpers.ts'

const K = { nl: KNOWLEDGE, je: KNOWLEDGE_JE }
const u = (content: string) => ({ role: 'user', content })

test('omzetter: elke u-vorm die in het kennisblok voorkomt, met de juiste verbuiging', () => {
  const cases: [string, string][] = [
    ['u spreekt rechtstreeks met de ingenieur', 'je spreekt rechtstreeks met de ingenieur'],
    ['Vertel wat u zoekt, dan krijgt u binnen één werkdag een indicatie.', 'Vertel wat je zoekt, dan krijg je binnen één werkdag een indicatie.'],
    ['Wat hebt u nodig?', 'Wat heb je nodig?'],
    ['Wat heeft u nodig?', 'Wat heb je nodig?'],
    ['Als u dat wilt.', 'Als je dat wilt.'],
    ['Wilt u dat?', 'Wil je dat?'],
    ['Kunt u dat doen?', 'Kun je dat doen?'],
    ['Bent u er klaar voor?', 'Ben je er klaar voor?'],
    ['U heeft een offerte.', 'Je hebt een offerte.'],
    ['Weet u wat u wilt?', 'Weet je wat je wilt?'],
    ['de toegangen zijn van u', 'de toegangen zijn van jou'],
    ['Kan iemand anders u beter helpen', 'Kan iemand anders je beter helpen'],
    ['Uw site moderner en sneller', 'Je site moderner en sneller'],
    ['zonder dat u uw plaats verliest', 'zonder dat je je plaats verliest'],
    ['Vanaf uw gsm', 'Vanaf je gsm'],
    ['U kijkt na en verstuurt.', 'Je kijkt na en verstuurt.'],
    ['Pas na uw akkoord start ik.', 'Pas na je akkoord start ik.'],
    ['Tegen dat u terug op kantoor bent', 'Tegen dat je terug op kantoor bent'],
  ]
  for (const [from, to] of cases) assert.equal(naarJeVorm(from), to, from)
})

test('omzetter: woorden die toevallig "u" bevatten of erop lijken blijven ongemoeid', () => {
  for (const x of ['Nuttig, ruim, uur, uren, tussen, UGent, gsm, UX, Ruud', 'Doorlooptijd 3 tot 5 weken', 'Elke ochtend een opgeruimde inbox', 'De uurtarieven']) assert.equal(naarJeVorm(x), x)
})

test('kennisblok in de je-vorm: geen u/uw meer, geen onbekende verbuigingen, dezelfde feiten', () => {
  assert.ok(KNOWLEDGE_JE.length > 1000 && String(KNOWLEDGE_JE) !== String(KNOWLEDGE))
  assert.ok(heeftUVorm(KNOWLEDGE), 'het gewone kennisblok heeft juist wel u-vormen (anders is deze test zinloos)')
  assert.ok(!heeftUVorm(KNOWLEDGE_JE), 'u/uw over in de je-vorm')
  assert.deepEqual(jeVormWaarschuwingen(KNOWLEDGE_JE), [], 'mogelijk onbekende omgekeerde werkwoordsvorm')
  assert.equal(naarJeVorm(String(KNOWLEDGE)), String(KNOWLEDGE_JE), 'het gegenereerde bestand is actueel (draai npm run bern:knowledge)')
  // dezelfde feiten: alle getallen, dienst-ids, e-mail en telefoon, in dezelfde volgorde
  const facts = (t: string) => (t.match(/\[\w\d\]|\d[\d.,]*|info@ginfinai\.be|\+32[\d ]+/g) ?? []).join('|')
  assert.equal(facts(KNOWLEDGE_JE), facts(KNOWLEDGE))
  assert.ok(!AMOUNT_RE.test(KNOWLEDGE_JE), 'bedrag in het kennisblok')
  // zelfde aantal regels en dezelfde regel-opbouw; alleen woorden verschillen
  assert.equal(KNOWLEDGE_JE.split('\n').length, KNOWLEDGE.split('\n').length)
})

test('onbekende omgekeerde werkwoordsvorm wordt gesignaleerd (vangnet voor toekomstige teksten)', () => {
  assert.equal(jeVormWaarschuwingen(naarJeVorm('Wat bespreekt u graag?')).length, 1, '"bespreekt je" is fout; de regels kennen dit werkwoord niet')
  assert.deepEqual(jeVormWaarschuwingen(naarJeVorm('Zodat u dat weet en wat u wilt, niet u maar jij.')), [])
  assert.deepEqual(jeVormWaarschuwingen('Dat je het weet en wat je wilt.'), [])
})

test('withRegister: alleen een je-bezoeker krijgt het je-kennisblok; formeel en Frans krijgen het gewone', () => {
  const base = buildSystemPrompt(KNOWLEDGE)
  const formal = withRegister(base, [u('Wat doet GinfinAI precies?')], K)
  assert.ok(formal.includes('Je krijgt') === false && formal.includes('U krijgt een duidelijke offerte'))
  const je = withRegister(base, [u('Kan je me ook iets vertellen over onderhoud?')], K)
  assert.ok(je.includes('Je krijgt een duidelijke offerte') && !je.includes('U krijgt een duidelijke offerte'), 'je-kennisblok')
  assert.ok(je.includes('Aanspreking in dit gesprek'), 'de regel over de aanspreekvorm staat er ook')
  assert.equal(je.split(KNOWLEDGE_JE).length - 1, 1, 'het kennisblok staat precies één keer in de prompt')
  const fr = withRegister(base, [u('Tu peux me dire combien coûte un site ?')], K)
  assert.ok(fr.includes('U krijgt een duidelijke offerte'), 'Frans tu: het kennisblok blijft het Nederlandse (het model vertaalt zelf)')
  assert.equal(withRegister(base, [u('Kan je me helpen?')]), base + withRegister('', [u('Kan je me helpen?')]), 'zonder kennisblok-parameter alleen de regel')
  // een prompt zonder het kennisblok (bv. een voorstel dat het wegneemt) wordt niet beschadigd
  assert.equal(withRegister('zonder kennisblok', [u('Kan je me helpen?')], K).startsWith('zonder kennisblok'), true)
})

test('Worker: de systeeminstructie die het model krijgt bevat bij "je" het kennisblok in de je-vorm', async () => {
  const run = async (messages: { role: string; content: string }[]) => {
    const { env, aiCalls } = fakeEnv({ ai: () => streamOf(sse({ response: 'Prima.' }, '[DONE]')) })
    const c = ctx()
    await readEvents(await handle(chatReq({ messages, turnstileToken: 't' }), env, c))
    await c.settle()
    return aiCalls[0].inputs.messages[0].content as string
  }
  const formal = await run([u('Wat doet GinfinAI precies?')])
  assert.ok(formal.includes(KNOWLEDGE) && !formal.includes(KNOWLEDGE_JE))
  const je = await run([u('Wat doet GinfinAI?'), { role: 'assistant', content: 'Websites en AI.' }, u('Kan je me ook iets vertellen over onderhoud?')])
  assert.ok(je.includes(KNOWLEDGE_JE) && !je.includes(KNOWLEDGE))
})
