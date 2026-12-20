import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AmountGuard } from '../src/amounts.ts'
import { repeatedClosingRe } from '../src/closing.ts'

const CLOSING = 'Elk AI-project begint met een gratis haalbaarheidsgesprek.'
const first = [
  { role: 'user', content: 'Wat is AI?' },
  { role: 'assistant', content: `AI is software die patronen herkent. ${CLOSING}` },
]

test('geen eerdere vermelding: niets weglaten', () => {
  assert.equal(repeatedClosingRe([{ role: 'user', content: 'Wat is AI?' }]), null)
})

test('al eerder genoemd: patroon actief', () => {
  assert.ok(repeatedClosingRe([...first, { role: 'user', content: 'En wat is een chatbot?' }]))
})

test('bezoeker vraagt er zelf naar: niets weglaten', () => {
  assert.equal(repeatedClosingRe([...first, { role: 'user', content: 'Wat is dat haalbaarheidsgesprek?' }]), null)
})

test('Frans en Engels worden herkend', () => {
  for (const c of ['Un entretien de faisabilité gratuit.', 'A free feasibility call.']) {
    assert.ok(repeatedClosingRe([{ role: 'user', content: 'a' }, { role: 'assistant', content: c }, { role: 'user', content: 'b' }]))
  }
})

test('de slotzin verdwijnt uit het tweede antwoord, de rest blijft, ook in kleine stukjes', () => {
  const text = `Een chatbot beantwoordt vragen. ${CLOSING}`
  for (const size of [1, 7, 500]) {
    const g = new AmountGuard('x', repeatedClosingRe([...first, { role: 'user', content: 'En een chatbot?' }]))
    let out = ''
    for (let i = 0; i < text.length; i += size) out += g.push(text.slice(i, i + size))
    out += g.flush()
    assert.equal(out.trim(), 'Een chatbot beantwoordt vragen.')
    assert.equal(g.dropped, 1)
  }
})
