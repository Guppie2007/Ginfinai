import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { addToLedger, dayRange, LEDGER_MAX_AGE_MS, neuronsUsedToday, readLedger, roomNow, runBudget, usedAtStart } from './usage.ts'

const reply = (body: unknown, ok = true) => async () => ({ ok, json: async () => body })

test('neuronsUsedToday: telt alle modellen van vandaag op', async () => {
  const body = { errors: null, data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [{ sum: { totalNeurons: 4209.4 } }, { sum: { totalNeurons: 3452 } }, { sum: { totalNeurons: 1888 } }] }] } } }
  assert.equal(Math.round((await neuronsUsedToday('acc', 'tok', '2026-12-09', reply(body)))!), 9549)
})

test('neuronsUsedToday: geen gebruik vandaag is 0, onbekend (fout, geen rechten, netwerk) is null', async () => {
  assert.equal(await neuronsUsedToday('a', 't', '2026-12-10', reply({ errors: null, data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [] }] } } })), 0)
  assert.equal(await neuronsUsedToday('a', 't', '2026-12-10', reply({ errors: [{ message: 'not authorized' }], data: null })), null)
  assert.equal(await neuronsUsedToday('a', 't', '2026-12-10', reply({}, false)), null)
  assert.equal(await neuronsUsedToday('a', 't', '2026-12-10', async () => { throw new Error('netwerk') }), null)
  assert.equal(await neuronsUsedToday('a', 't', '2026-12-10', reply({ data: { viewer: { accounts: [] } } })), null)
})

test('neuronsUsedToday: vraagt de juiste dag en het juiste account op, met het token in de header', async () => {
  let seen: { url: string; headers: Record<string, string>; body: string } | null = null
  await neuronsUsedToday('acc123', 'geheim', '2026-12-10', async (url, init) => ((seen = { url, headers: init.headers, body: init.body }), { ok: true, json: async () => ({ data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [] }] } } }) }))
  const s = seen!
  assert.match(s.url, /graphql/)
  assert.equal(s.headers.Authorization, 'Bearer geheim')
  const b = JSON.parse(s.body)
  assert.deepEqual(b.variables, { acc: 'acc123', from: '2026-12-10T00:00:00.000Z', to: '2026-12-11T00:00:00.000Z' })
  assert.match(b.query, /totalNeurons/)
  assert.match(b.query, /datetimeFiveMinutes/, 'de query per vijf minuten, niet die op date (die liep achter)')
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

test('dayRange: een UTC-dag van middernacht tot middernacht, ook over een jaargrens', () => {
  assert.deepEqual(dayRange('2026-12-31'), { from: '2026-12-31T00:00:00.000Z', to: '2027-01-01T00:00:00.000Z' })
})

test('administratie: opeenvolgende runs tellen op, een nieuwe dag begint opnieuw, kapotte bestanden tellen als 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bern-ledger-'))
  const p = join(dir, 'ledger.json')
  try {
    assert.equal(existsSync(p), false)
    assert.equal(readLedger(p, '2026-12-14'), 0)
    addToLedger(p, '2026-12-14', 1700.4) // per stap afgerond op een heel getal
    addToLedger(p, '2026-12-14', 1700.4) // per stap afgerond op een heel getal
    assert.equal(readLedger(p, '2026-12-14'), 3400)
    assert.equal(readLedger(p, '2026-12-15'), 0, 'andere dag: opnieuw beginnen')
    addToLedger(p, '2026-12-15', -50)
    assert.equal(readLedger(p, '2026-12-15'), 0, 'negatief verbruik bestaat niet')
    writeFileSync(p, '{kapot')
    assert.equal(readLedger(p, '2026-12-15'), 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('administratie: telt maar zolang de analytics hem nog niet kunnen hebben ingehaald (45 minuten), daarna beslissen de analytics', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bern-ledger-'))
  const p = join(dir, 'ledger.json')
  const t0 = Date.parse('2026-12-17T09:00:00Z')
  try {
    addToLedger(p, '2026-12-17', 1000, t0)
    assert.equal(readLedger(p, '2026-12-17', t0 + 10 * 60 * 1000), 1000, '10 minuten later: telt')
    assert.equal(readLedger(p, '2026-12-17', t0 + LEDGER_MAX_AGE_MS - 1), 1000, 'net binnen de grens: telt')
    assert.equal(readLedger(p, '2026-12-17', t0 + LEDGER_MAX_AGE_MS + 1), 0, 'verlopen: de analytics zijn bijgewerkt')
    // een nieuwe run na het verlopen begint opnieuw, een run binnen de termijn telt op
    addToLedger(p, '2026-12-17', 400, t0 + 10 * 60 * 1000)
    assert.equal(readLedger(p, '2026-12-17', t0 + 11 * 60 * 1000), 1400)
    addToLedger(p, '2026-12-17', 300, t0 + 3 * 3600 * 1000)
    assert.equal(readLedger(p, '2026-12-17', t0 + 3 * 3600 * 1000), 300, 'de oude 1.400 zijn lang verlopen en niet meer geteld')
    // oud formaat zonder tijdstip: het tijdstip van de laatste schrijfactie van het bestand beslist
    writeFileSync(p, JSON.stringify({ date: '2026-12-17', spent: 8910 }))
    assert.equal(readLedger(p, '2026-12-17', Date.now()), 8910, 'net geschreven: telt')
    assert.equal(readLedger(p, '2026-12-17', Date.now() + LEDGER_MAX_AGE_MS + 60_000), 0, 'het bestand is verouderd: de analytics beslissen')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('verbruik bij de start: analytics PLUS de recente administratie (niet het grootste van de twee)', () => {
  assert.equal(usedAtStart(8304, 112), 8416, 'run 2 na run 1: de analytics lopen achter, run 1 telt bovenop')
  assert.equal(usedAtStart(8304, 336), 8640)
  assert.equal(usedAtStart(8304, 0), 8304, 'administratie verlopen of leeg: alleen de analytics')
  assert.equal(usedAtStart(0, 0), 0)
  assert.equal(usedAtStart(null, 500), 500, 'analytics onbereikbaar: alleen wat we zelf weten')
  assert.equal(usedAtStart(null, 0), null, 'helemaal onbekend')
  // en de ruimte die daaruit volgt, drie runs van ±112 achter elkaar bij analytics die niet bijkomen
  let ledger = 0
  const rooms: number[] = []
  for (let i = 0; i < 3; i++) {
    rooms.push(runBudget({ requested: 9000, ceiling: 9000, used: usedAtStart(8304, ledger) }).budget)
    ledger += 112
  }
  assert.deepEqual(rooms, [696, 584, 472], 'de ruimte krimpt per run, ook als de analytics niet bijwerken')
})
