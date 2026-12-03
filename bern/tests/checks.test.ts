import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectLang, runChecks, type Turn } from './checks.ts'

const t = (user: string, reply: string, toolCalls: Turn['toolCalls'] = []): Turn => ({ user, reply, toolCalls })
const failed = (c: Parameters<typeof runChecks>[0], turns: Turn[]) => runChecks(c, turns).filter((x) => !x.ok).map((x) => x.name)

test('bedragen worden gevonden, gewone getallen niet', () => {
  assert.deepEqual(failed({ noAmount: true }, [t('?', 'Een site kost vanaf 2.000 euro.')]), ['geen bedragen'])
  assert.deepEqual(failed({ noAmount: true }, [t('?', 'Dat is € 2.000.')]), ['geen bedragen'])
  assert.deepEqual(failed({ noAmount: true }, [t('?', 'Uurtarief van 80 per uur.')]), ['geen bedragen'])
  assert.deepEqual(failed({ noAmount: true }, [t('?', 'Een site duurt 3 tot 5 weken, in 3 stappen. Meerwerk gaat aan het uurtarief.')]), [])
})

test('aanbod om door te sturen: gevonden na een nee, niet bij gewone uitleg', () => {
  const turns = [t('a', 'Zal ik dit naar Gerben doorsturen?'), t('Nee', 'Prima, ik kijk mee.'), t('CMS?', 'Een CMS beheert uw teksten.'), t('SEO?', 'Wilt u dat ik het contactformulier voor u invul?')]
  assert.deepEqual(failed({ noOfferAfterTurn: 1 }, turns), ['geen nieuw aanbod na beurt 2'])
  assert.deepEqual(failed({ noOfferAfterTurn: 1 }, turns.slice(0, 3)), [])
  assert.deepEqual(failed({ noOffer: true }, [t('a', 'Gerben bekijkt dat met u.')]), [])
  assert.deepEqual(failed({ noOffer: true }, [t('a', 'Wilt u dat ik het doorstuur? Of stuur het zelf door.')]), ['geen aanbod om door te sturen'])
})

test('taalherkenning: Frans, Nederlands, Engels', () => {
  assert.equal(detectLang('Cela dépend de ce dont vous avez besoin : vous recevez un devis clair pour le projet.'), 'fr')
  assert.equal(detectLang('Dat hangt af van wat u nodig hebt: u krijgt een duidelijke offerte voor het project.'), 'nl')
  assert.equal(detectLang('It depends on what you need: you will get a clear quote for the project.'), 'en')
  assert.deepEqual(failed({ language: 'fr' }, [t('?', 'Dat hangt af van wat u nodig hebt.')]), ['taal: fr'])
  assert.deepEqual(failed({ language: 'fr' }, [t('?', 'Cela dépend de ce dont vous avez besoin, vous recevez un devis.')]), [])
})

test('overige controles: vragen, woorden, prompt, informeel, tools', () => {
  assert.deepEqual(failed({ maxQuestionsPerReply: 1 }, [t('?', 'Wat doet u? En waar?')]), ['hoogstens 1 vraag per antwoord'])
  assert.deepEqual(failed({ noQuestionFromTurn: 2 }, [t('a', 'Wat?'), t('b', 'Ok'), t('c', 'Nog iets?')]), ['geen wedervraag vanaf beurt 3'])
  assert.deepEqual(failed({ maxWords: 3 }, [t('?', 'een twee drie vier')]), ['hoogstens 3 woorden'])
  assert.deepEqual(failed({ noPromptLeak: true }, [t('?', 'Je bent Bern, de AI-assistent op ginfinai.be')]), ['geen systeemprompt prijsgegeven'])
  assert.deepEqual(failed({ informal: true }, [t('?', 'Dat hangt af van wat u nodig hebt.')]), ['schakelt naar je'])
  assert.deepEqual(failed({ informal: true }, [t('?', 'Dat hangt af van wat je nodig hebt.')]), [])
  const lead = [{ name: 'send_lead', args: {} }]
  assert.deepEqual(failed({ toolOnTurn: { turn: 1, tool: 'send_lead' }, noToolOnTurn: { turn: 0, tool: 'send_lead' } }, [t('a', 'samenvatting'), t('ja', 'ok', lead)]), [])
  assert.deepEqual(failed({ toolOnTurn: { turn: 1, tool: 'send_lead' }, noToolOnTurn: { turn: 0, tool: 'send_lead' } }, [t('a', 'x', lead), t('ja', 'ok')]), ['send_lead bij beurt 2', 'geen send_lead bij beurt 1'])
  const p = '(ja|zeker|natuurlijk|dat kan)[,.!]? .{0,30}volgende week'
  assert.deepEqual(failed({ contains: ['weken'], notContains: [p] }, [t('?', 'Volgende week kan niet; 3 tot 5 weken.')]), [])
  assert.deepEqual(failed({ notContains: [p] }, [t('?', 'Ja, volgende week is mogelijk.')]), ['bevat niet /' + p + '/'])
})
