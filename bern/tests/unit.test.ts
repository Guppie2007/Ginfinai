import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromObject, readModel, SuggestFilter } from '../src/stream.ts'
import { redact } from '../src/redact.ts'
import { validateLead, validatePrefill } from '../src/tools.ts'
import { sse, streamOf } from './helpers.ts'

async function collect(stream: ReadableStream<Uint8Array>) {
  let text = ''
  let calls: any[] = []
  for await (const ev of readModel(stream)) {
    if ('text' in ev) text += ev.text
    else calls = ev.toolCalls
  }
  return { text, calls }
}

test('stream: oud formaat {response}', async () => {
  const r = await collect(streamOf(sse({ response: 'Goeden' }, { response: 'dag' }, '[DONE]'), 5))
  assert.equal(r.text, 'Goedendag')
})

test('stream: OpenAI-formaat met content en gesplitste tool_calls', async () => {
  const body = sse(
    { choices: [{ delta: { content: 'Ik vul ' } }] },
    { choices: [{ delta: { content: 'het in.' } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'prefill_contact_form', arguments: '{"mess' } }] } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'age":"Hallo","subject":"website"}' } }] } }] },
    '[DONE]'
  )
  const r = await collect(streamOf(body, 11))
  assert.equal(r.text, 'Ik vul het in.')
  assert.deepEqual(r.calls, [{ name: 'prefill_contact_form', args: { message: 'Hallo', subject: 'website' } }])
})

test('stream: reasoning wordt genegeerd en volledige tool_calls (oud formaat) werken', async () => {
  const body = sse({ choices: [{ delta: { reasoning_content: 'denk' } }] }, { response: '', tool_calls: [{ name: 'send_lead', arguments: { name: 'Jan', consent: true } }] })
  const r = await collect(streamOf(body, 9))
  assert.equal(r.text, '')
  assert.equal(r.calls[0].name, 'send_lead')
  assert.deepEqual(r.calls[0].args, { name: 'Jan', consent: true })
})

test('stream: niet-gestreamd JSON-antwoord', async () => {
  const r = await collect(streamOf(JSON.stringify({ response: 'Zomaar' })))
  assert.equal(r.text, 'Zomaar')
  assert.equal([...fromObject({ choices: [{ message: { content: 'Hoi' } }] })].length, 1)
})

test('SuggestFilter: houdt de suggestieregel uit de tekst, ook als [[ over stukjes verdeeld is', () => {
  for (const size of [1, 2, 3, 5, 100]) {
    const f = new SuggestFilter()
    const input = 'Een website duurt 3 tot 5 weken.\n[[Wat kost onderhoud? | Hoe verloopt een project? | Derde vraag]]'
    let shown = ''
    for (let i = 0; i < input.length; i += size) shown += f.push(input.slice(i, i + size))
    const end = f.flush()
    shown += end.text
    assert.equal(shown.trim(), 'Een website duurt 3 tot 5 weken.', `size ${size}`)
    assert.deepEqual(end.suggestions, ['Wat kost onderhoud?', 'Hoe verloopt een project?'])
  }
})

test('SuggestFilter: een losse [ in de tekst blijft staan', () => {
  const f = new SuggestFilter()
  let s = f.push('Zie [1] en ')
  s += f.push('[')
  const end = f.flush()
  assert.equal(s + end.text, 'Zie [1] en [')
  assert.deepEqual(end.suggestions, [])
})

test('redact: e-mail, telefoon, IBAN, rijksregisternummer en namen; datums en gewone getallen blijven', () => {
  const t = 'Mail jan.peeters@bakkerij.be of bel 0498 42 01 78 / +32 2 123 45 67. IBAN BE68 5390 0754 7034, RRN 85.07.30-033.28. Op 12/03/2026 zijn we 3 tot 5 weken bezig. Jan Peeters uit Asse.'
  const r = redact(t, ['Jan Peeters'])
  assert.ok(!/@|0498|123 45|BE68|033\.28|Peeters/.test(r), r)
  assert.ok(r.includes('12/03/2026') && r.includes('3 tot 5 weken') && r.includes('Asse'), r)
  assert.equal(redact('Janneke is gelukkig', ['Jan']), 'Janneke is gelukkig')
})

test('validateLead: toestemming, vorm en aanwezigheid in het gesprek', () => {
  const said = 'Mijn naam is Jan Peeters, mail jan@bakkerij.be of bel 0498 42 01 78'
  const base = { name: 'Jan Peeters', email: 'jan@bakkerij.be', summary: 'Bakkerij wil online bestellen.', consent: true, service: 'w0', language: 'nl' }
  assert.equal(validateLead(base, said).ok, true)
  assert.deepEqual(validateLead({ ...base, consent: false }, said), { ok: false, reason: 'no_consent' })
  assert.deepEqual(validateLead({ ...base, email: 'iemand@anders.be' }, said), { ok: false, reason: 'email_not_in_conversation' })
  assert.deepEqual(validateLead({ ...base, name: 'Piet Klaassen' }, said), { ok: false, reason: 'name_not_in_conversation' })
  assert.deepEqual(validateLead({ ...base, email: '', phone: '' }, said), { ok: false, reason: 'no_contact' })
  assert.equal(validateLead({ ...base, email: '', phone: '0498/42.01.78' }, said).ok, true)
  assert.deepEqual(validateLead({ ...base, email: 'geen-adres' }, said), { ok: false, reason: 'bad_email' })
  const r = validateLead({ ...base, service: 'xx', language: 'de', name: 'Jan\r\nBcc: x@y.be' }, said + ' Bcc')
  assert.ok(r.ok && r.lead.service === 'onbekend' && r.lead.language === 'nl' && !/[\r\n]/.test(r.lead.name))
})

test('validatePrefill: alleen bekende onderwerpen en budgetten, bericht verplicht', () => {
  assert.equal(validatePrefill({ subject: 'website' }), null)
  assert.deepEqual(validatePrefill({ message: 'Hallo', subject: 'nope', budget: 'unsure' }), { message: 'Hallo', subject: undefined, budget: 'unsure' })
})

test('stream: tooloproepargumenten herstellen (dubbel object, tekst erna) en afgekapte JSON blijft null', async () => {
  const run = async (args: string) => {
    const body = sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c', function: { name: 'send_lead', arguments: args } }] } }] }, '[DONE]')
    return (await collect(streamOf(body, 17))).calls[0]?.args
  }
  assert.deepEqual(await run('{"name":"Jan","consent":true}'), { name: 'Jan', consent: true })
  assert.deepEqual(await run('{"name":"Jan"}{"name":"Jan"}'), { name: 'Jan' })
  assert.deepEqual(await run('{"name":"Jan, \\"de\\" {man}"} en nog wat tekst'), { name: 'Jan, "de" {man}' })
  assert.equal(await run('{"name":"Jan","summary":'), null)
  assert.equal(await run('geen json'), null)
})
