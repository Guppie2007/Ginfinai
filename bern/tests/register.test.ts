import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectLanguage } from '../src/language.ts'
import { registerNote, visitorRegister, withRegister } from '../src/register.ts'
import { handle } from '../src/handler.ts'
import { chatReq, ctx, fakeEnv, readEvents, sse, streamOf } from './helpers.ts'

const u = (content: string) => ({ role: 'user', content })
const b = (content: string) => ({ role: 'assistant', content })

test('taalherkenning: Nederlands, Frans, Engels; bij twijfel Nederlands', () => {
  assert.equal(detectLanguage('Hey, wa kost da?'), 'nl')
  assert.equal(detectLanguage('Wat doet GinfinAI precies?'), 'nl')
  assert.equal(detectLanguage('Kun je me vertellen wat een website kost?'), 'nl')
  assert.equal(detectLanguage('Je voudrais un nouveau site pour mon restaurant à Bruxelles.'), 'fr', '"je" is hier Frans (ik)')
  assert.equal(detectLanguage('Tu peux me dire combien coûte un site ?'), 'fr')
  assert.equal(detectLanguage('Combien coûte un site?'), 'fr')
  assert.equal(detectLanguage('How much does a website cost?'), 'en')
  assert.equal(detectLanguage('Ok'), 'nl')
  assert.equal(detectLanguage(''), 'nl')
})

test('register: "u" blijft het standaardregister; "je/jij/jouw" of "tu" schakelt', () => {
  assert.equal(visitorRegister([]), 'formal')
  assert.equal(visitorRegister([u('Wat doet GinfinAI precies?')]), 'formal')
  assert.equal(visitorRegister([u('Hey, wa kost da?')]), 'formal', 'informeel taalgebruik zonder je/jij is geen signaal (besluit eigenaar bij test 10)')
  assert.equal(visitorRegister([u('Kun je me vertellen wat een website kost?')]), 'je', 'eerste bericht met je')
  assert.equal(visitorRegister([u('Wat doet GinfinAI?'), b('GinfinAI bouwt websites.'), u('Kan je me ook iets vertellen over onderhoud?')]), 'je', 'halverwege (test 10b)')
  assert.equal(visitorRegister([u('Heb jij ervaring met webshops?')]), 'je')
  assert.equal(visitorRegister([u('Wat zijn jouw tarieven?')]), 'je')
  assert.equal(visitorRegister([u('Tu peux me dire combien coûte un site ?')]), 'tu')
  assert.equal(visitorRegister([u('Peux-tu m’aider avec un site ?')]), 'tu')
  assert.equal(visitorRegister([u('Je voudrais un nouveau site pour mon restaurant à Bruxelles.')]), 'formal', 'Frans "je" is "ik", geen signaal')
})

test('register: "jullie" (het bedrijf, meervoud) is geen signaal; berichten van Bern tellen niet mee; informeel blijft informeel', () => {
  assert.equal(visitorRegister([u('Werken jullie ook in Antwerpen?')]), 'formal')
  assert.equal(visitorRegister([u('Wat doet GinfinAI?'), b('Als je wilt, vertel ik je graag meer over onze diensten.')]), 'formal', 'Bern zegt zelf "je": dat verandert het register van de bezoeker niet')
  assert.equal(visitorRegister([u('Kun je me helpen?'), b('Zeker.'), u('Wat kost onderhoud?')]), 'je', 'eenmaal "je" blijft "je", ook als een later bericht zelf geen je bevat')
  assert.equal(visitorRegister([u('Tu peux m’aider ?'), b('Oui.'), u('Combien coûte un site ?')]), 'tu')
})

test('register: de taal van het laatste bericht beslist welke vorm telt', () => {
  assert.equal(visitorRegister([u('Kun je me helpen?'), b('Zeker.'), u('Combien coûte un site ?')]), 'formal', 'eerst Nederlands met je, nu Frans zonder tu: vous')
  assert.equal(visitorRegister([u('Tu peux m’aider ?'), b('Oui.'), u('Wat kost een website?')]), 'formal', 'eerst Frans met tu, nu Nederlands zonder je: u')
  assert.equal(visitorRegister([u('How much does a website cost?')]), 'formal', 'Engels heeft geen u/je: geen regel')
})

test('registerNote: een korte regel in het Nederlands, leeg bij formeel; withRegister plakt hem eronder', () => {
  assert.equal(registerNote('formal'), '')
  assert.match(registerNote('je'), /"je", "jij" en "jouw".*geen "u" of "uw"/)
  assert.match(registerNote('tu'), /Frans met "tu".*geen "vous"/)
  assert.ok(registerNote('je').length < 400 && registerNote('tu').length < 400, 'weinig extra invoertokens')
  assert.equal(withRegister('PROMPT', [u('Wat doet u?')]), 'PROMPT')
  assert.ok(withRegister('PROMPT', [u('Kun je me helpen?')]).startsWith('PROMPT\n\nAanspreking in dit gesprek'))
})

test('Worker: de regel over je/tu gaat mee in de systeeminstructie, alleen als de bezoeker je/tu schrijft', async () => {
  const run = async (messages: { role: string; content: string }[]) => {
    const { env, aiCalls } = fakeEnv({ ai: () => streamOf(sse({ response: 'Prima.' }, '[DONE]')) })
    const c = ctx()
    await readEvents(await handle(chatReq({ messages, turnstileToken: 't' }), env, c))
    await c.settle()
    return aiCalls[0].inputs.messages[0].content as string
  }
  assert.ok(!(await run([u('Wat doet GinfinAI precies?')])).includes('Aanspreking in dit gesprek'))
  assert.ok((await run([u('Wat doet GinfinAI precies?'), b('Websites en AI.'), u('Kan je me ook iets vertellen over onderhoud?')])).includes('geen "u" of "uw" meer'))
  assert.ok((await run([u('Tu peux me dire combien coûte un site ?')])).includes('geen "vous" of "votre" meer'))
  assert.ok(!(await run([u('Je voudrais un nouveau site pour mon restaurant.')])).includes('Aanspreking in dit gesprek'), 'Frans "je" = ik')
})
