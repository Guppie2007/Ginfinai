import { test } from 'node:test'
import assert from 'node:assert/strict'
import { neuronsUsedToday, roomNow, runBudget } from './usage.ts'

const reply = (body: unknown, ok = true) => async () => ({ ok, json: async () => body })

test('neuronsUsedToday: telt alle modellen van vandaag op', async () => {
  const body = { errors: null, data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [{ sum: { totalNeurons: 4209.4 } }, { sum: { totalNeurons: 3452 } }, { sum: { totalNeurons: 1888 } }] }] } } }
  assert.equal(Math.round((await neuronsUsedToday('acc', 'tok', '2026-12-09', reply(body)))!), 9549)
})

test('neuronsUsedToday: geen gebruik vandaag is 0, onbekend (fout, geen rechten, netwerk) is null', async () => {
  assert.equal(await neuronsUsedToday('a', 't', 'd', reply({ errors: null, data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [] }] } } })), 0)
  assert.equal(await neuronsUsedToday('a', 't', 'd', reply({ errors: [{ message: 'not authorized' }], data: null })), null)
  assert.equal(await neuronsUsedToday('a', 't', 'd', reply({}, false)), null)
  assert.equal(await neuronsUsedToday('a', 't', 'd', async () => { throw new Error('netwerk') }), null)
  assert.equal(await neuronsUsedToday('a', 't', 'd', reply({ data: { viewer: { accounts: [] } } })), null)
})

test('neuronsUsedToday: vraagt de juiste dag en het juiste account op, met het token in de header', async () => {
  let seen: { url: string; headers: Record<string, string>; body: string } | null = null
  await neuronsUsedToday('acc123', 'geheim', '2026-12-10', async (url, init) => ((seen = { url, headers: init.headers, body: init.body }), { ok: true, json: async () => ({ data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [] }] } } }) }))
  const s = seen!
  assert.match(s.url, /graphql/)
  assert.equal(s.headers.Authorization, 'Bearer geheim')
  const b = JSON.parse(s.body)
  assert.deepEqual(b.variables, { acc: 'acc123', d: '2026-12-10' })
  assert.match(b.query, /totalNeurons/)
})

test('runBudget: de run mag nooit boven het plafond voor het hele account komen', () => {
  assert.equal(runBudget({ requested: 9000, ceiling: 9000, used: 0 }).budget, 9000)
  assert.equal(runBudget({ requested: 9000, ceiling: 9000, used: 9550 }).budget, 0, 'al boven het plafond: niets meer')
  assert.equal(runBudget({ requested: 9000, ceiling: 9000, used: 6000 }).budget, 3000)
  assert.equal(runBudget({ requested: 2000, ceiling: 9000, used: 100 }).budget, 2000, 'een kleiner gevraagd budget blijft gelden')
  assert.match(runBudget({ requested: 9000, ceiling: 9000, used: 6000 }).note, /6000 van 10000/)
})

test('runBudget: onbekend verbruik geeft een voorzichtige bovengrens, nooit het volle budget', () => {
  const b = runBudget({ requested: 9000, ceiling: 9000, used: null })
  assert.equal(b.budget, 4000)
  assert.match(b.note, /onbekend/)
  assert.equal(runBudget({ requested: 1500, ceiling: 9000, used: null }).budget, 1500)
})

test('roomNow: de analytics lopen achter, dus het grootste van "analytics nu" en "begin + eigen verbruik"', () => {
  assert.equal(roomNow({ ceiling: 9000, usedAtStart: 1000, usedNow: 1000, spent: 3000 }), 5000, 'analytics nog niet bijgewerkt: eigen telling telt')
  assert.equal(roomNow({ ceiling: 9000, usedAtStart: 1000, usedNow: 6500, spent: 3000 }), 2500, 'iets anders verbruikte ook: de analytics tellen')
  assert.equal(roomNow({ ceiling: 9000, usedAtStart: 8000, usedNow: null, spent: 2000 }), 0, 'nooit negatief')
  assert.equal(roomNow({ ceiling: 9000, usedAtStart: null, usedNow: null, spent: 100 }), null, 'helemaal onbekend')
  assert.equal(roomNow({ ceiling: 9000, usedAtStart: null, usedNow: 2000, spent: 100 }), 7000, 'begin onbekend maar nu bekend')
})
