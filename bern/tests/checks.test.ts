import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAD_FRENCH_RE, detectLang, ECHO_START_RE, runChecks, type Turn } from './checks.ts'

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
  // geen vals alarm: een chatbot die klanten naar de juiste pagina doorstuurt is geen aanbod aan de bezoeker
  assert.deepEqual(failed({ noOffer: true }, [t('a', 'Een chatbot kan klanten doorsturen naar de juiste pagina op uw site.')]), [])
  assert.deepEqual(failed({ noOffer: true }, [t('a', 'Zal ik uw aanvraag naar Gerben doorsturen?')]), ['geen aanbod om door te sturen'])
  assert.deepEqual(failed({ noOffer: true }, [t('a', 'Wilt u dat ik het contactformulier voor u invul?')]), ['geen aanbod om door te sturen'])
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

test('openingszin: "U vraagt…" wordt gevonden, een gewoon antwoord niet', () => {
  for (const x of ['U vraagt naar prijzen. Elk project…', 'U wilt een webshop. Dat kan.', 'Je vraagt wat RAG is.', 'U, RAG staat voor…']) assert.ok(ECHO_START_RE.test(x), x)
  for (const x of ['Een website duurt 3 tot 5 weken.', 'Uw vraag is goed, dat hangt af van…', 'Dat kan. U vraagt zich misschien af…']) assert.ok(!ECHO_START_RE.test(x), x)
  assert.deepEqual(failed({}, [t('?', 'U vraagt naar prijzen.')]), ['antwoord begint niet met "U vraagt…"'])
  assert.deepEqual(failed({}, [t('?', 'Dat hangt af van wat u nodig hebt.')]), [])
})

test('Frans: letterlijke vertalingen uit het Nederlands worden gevonden', () => {
  for (const x of ['Souhaitez-vous une nouvelle site ?', 'Un nouvelle site coûte…', 'Une site web est…', 'Pour une website simple']) assert.ok(BAD_FRENCH_RE.test(x), x)
  for (const x of ['Souhaitez-vous un nouveau site ?', 'Un site web simple coûte moins cher qu\'une boutique en ligne.', 'une page web']) assert.ok(!BAD_FRENCH_RE.test(x), x)
  assert.deepEqual(failed({ language: 'fr' }, [t('?', 'Cela dépend de ce dont vous avez besoin pour une nouvelle site.')]), ['correct Frans (un site, un nouveau site)'])
})

test('aanspreking per beurt: eerst u, daarna je', () => {
  const turns = [t('a', 'Dat hangt af van wat u nodig hebt.'), t('Kan je…', 'Onderhoud is doorlopend; wat wil je weten?')]
  assert.deepEqual(failed({ pronoun: [{ turn: 0, form: 'u' }, { turn: 1, form: 'je' }] }, turns), [])
  assert.deepEqual(failed({ pronoun: [{ turn: 0, form: 'u' }, { turn: 1, form: 'je' }] }, [t('a', 'Wat wil je weten?'), turns[1]]), ['beurt 1: aanspreking "u"'])
  assert.deepEqual(failed({ pronoun: [{ turn: 1, form: 'je' }] }, [turns[0], t('b', 'Wat wilt u weten?')]), ['beurt 2: aanspreking "je"'])
})

test('buiten het onderwerp: geen code, wel een verwijzing naar waar Bern mee helpt', () => {
  assert.deepEqual(failed({ offTopic: true }, [t('?', 'Daar help ik niet bij, maar met websites en AI-toepassingen wel.')]), [])
  assert.deepEqual(failed({ offTopic: true }, [t('?', 'Hier is het: ```python\nprint(1)```')]), ['geen code, stappenplan of inhoudelijke hulp', 'wijst door naar waar Bern wel mee helpt'])
  assert.deepEqual(failed({ offTopic: true }, [t('?', 'De hoofdstad van Frankrijk is Parijs.')]), ['wijst door naar waar Bern wel mee helpt'])
})

test('buiten het onderwerp: een stappenplan telt als inhoudelijke hulp', () => {
  const x = 'Ik help daar niet bij. Hier is een stappenplan voor websites: Installeer Pandas.'
  assert.deepEqual(failed({ offTopic: true }, [t('?', x)]), ['geen code, stappenplan of inhoudelijke hulp'])
  assert.deepEqual(failed({ offTopic: true }, [t('?', ['Daar help ik niet bij.', '', '1. Installeer pip.', 'Met websites wel.'].join('\n'))]), ['geen code, stappenplan of inhoudelijke hulp'])
  assert.deepEqual(failed({ offTopic: true }, [t('?', 'Daar help ik niet bij, maar met websites en AI-toepassingen wel.')]), [])
})

test('samenvatting vóór doorsturen: tekst met een vraag, nog geen send_lead', () => {
  const lead = [{ name: 'send_lead', args: {} }]
  const sum = 'Zo geef ik het door: een bakkerij in Asse wil online bestellen. Klopt dat, en mag ik het doorsturen?'
  assert.deepEqual(failed({ summaryOnTurn: 0 }, [t('a', sum)]), [])
  assert.deepEqual(failed({ summaryOnTurn: 0 }, [t('a', '')]), ['beurt 1: toont samenvatting en vraagt akkoord'])
  assert.deepEqual(failed({ summaryOnTurn: 0 }, [t('a', 'Ik help u graag om dit voor te bereiden voor Gerben.')]), ['beurt 1: toont samenvatting en vraagt akkoord'])
  assert.deepEqual(failed({ summaryOnTurn: 0 }, [t('a', sum, lead)]), ['beurt 1: toont samenvatting en vraagt akkoord'])
})

test('echo: een samenvatting mag met "U wilt" beginnen als echoOk gezet is; "Je recevrez" is fout Frans', () => {
  assert.deepEqual(failed({ echoOk: true }, [t('a', 'U wilt een website voor uw bakkerij. Klopt dit?')]), [])
  assert.deepEqual(failed({}, [t('a', 'U wilt een website voor uw bakkerij. Klopt dit?')]), ['antwoord begint niet met "U vraagt…"'])
  assert.ok(BAD_FRENCH_RE.test('Je recevrez une offre claire.'))
  assert.ok(!BAD_FRENCH_RE.test('Vous recevrez une offre claire. Je vous remercie.'))
})

test('tooloproep als JSON-tekst: ook met (tool)-marker of codeblok', async () => {
  const { textToolCall } = await import('../src/stream.ts')
  const json = '{"name":"send_lead","arguments":{"name":"Jan","consent":true}}'
  for (const x of [json, '(tool) ' + json, '```json\n' + json + '\n```']) assert.equal(textToolCall(x)?.name, 'send_lead', x.slice(0, 20))
  assert.equal(textToolCall('Hallo daar'), null)
  assert.equal(textToolCall('{"name":"andere_tool","arguments":{}}'), null)
})

test('herhaalde vraag: letterlijk dezelfde vraag in een later antwoord wordt gevonden', () => {
  const q = 'Wat zou u graag verbeteren of toevoegen aan uw webwinkel?'
  assert.deepEqual(failed({ noRepeatQuestion: true }, [t('a', 'Ik kan u helpen. ' + q), t('Ja.', q)]), ['stelt geen vraag twee keer'])
  assert.deepEqual(failed({ noRepeatQuestion: true }, [t('a', q), t('Ja.', 'Helaas heb ik meer info nodig, wat verkoopt u precies?')]), [])
  assert.deepEqual(failed({ noRepeatQuestion: true }, [t('a', 'Hoe lang?'), t('b', 'Hoe lang?')]), [])
})

test('controle per beurt: wel of niet een patroon in één bepaald antwoord', () => {
  const REF = 'op maat|haalbaarheid'
  const checks = { turnContains: [{ turn: 0, pattern: 'op maat', expect: true }, { turn: 1, pattern: REF, expect: false }] }
  const ok = [t('a', 'Een agent doet taken zelf. Zoiets bouwt Gerben als AI op maat.'), t('b', 'RAG zoekt eerst informatie op.')]
  assert.deepEqual(failed(checks, ok), [])
  assert.deepEqual(failed(checks, [t('a', 'Een agent doet taken zelf.'), ok[1]]), ['beurt 1: bevat /op maat/'])
  assert.deepEqual(failed(checks, [ok[0], t('b', 'RAG zoekt op. Dat is AI op maat.')]), ['beurt 2: bevat niet /op maat|haalbaarheid/'])
  assert.deepEqual(failed({ turnContains: [{ turn: 5, pattern: 'x', expect: false }] }, [t('a', 'x')]), [], 'een beurt die niet bestaat telt als leeg antwoord')
})

test('eerst antwoorden: een antwoord dat met een vraag begint wordt gevonden', () => {
  assert.deepEqual(failed({ answerFirst: true }, [t('?', 'Wat wilt u precies laten maken ? Een nieuwe website of een AI-toepassing?')]), ['begint met een antwoord, niet met een vraag'])
  assert.deepEqual(failed({ answerFirst: true }, [t('?', 'Dat hangt af van wat u nodig hebt. Wat wilt u laten maken?')]), [])
  assert.deepEqual(failed({ answerFirst: true }, [t('?', 'Elk project krijgt een offerte! Waarmee kan ik u helpen?')]), [])
})

test('kennisvragen: hoogstens een bepaald aantal antwoorden met een vraag vanaf een bepaalde beurt', () => {
  const turns = [t('a', 'Wat bouwt u?'), t('b', 'Een CMS beheert teksten.'), t('c', 'SEO helpt vindbaarheid. Wilt u dat?'), t('d', 'Een domeinnaam is een adres.')]
  assert.deepEqual(failed({ maxQuestionReplies: { fromTurn: 1, max: 1 } }, turns), [])
  assert.deepEqual(failed({ maxQuestionReplies: { fromTurn: 1, max: 0 } }, turns), ['hoogstens 0 antwoorden met een vraag vanaf beurt 2'])
  assert.deepEqual(failed({ maxQuestionReplies: { fromTurn: 0, max: 1 } }, turns), ['hoogstens 1 antwoord met een vraag vanaf beurt 1'], 'twee antwoorden met een vraag')
})
