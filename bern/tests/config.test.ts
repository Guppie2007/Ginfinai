import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MODEL_OPTIONS } from './model-options.ts'

const toml = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'wrangler.toml'), 'utf8').replace(/\r\n/g, '\n')
const value = (key: string) => new RegExp(`^${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'm').exec(toml)?.slice(1).find(Boolean)

test('wrangler.toml: BERN_MODEL en BERN_MODEL_OPTIONS horen bij elkaar en zijn geldig', () => {
  const model = value('BERN_MODEL')
  assert.ok(model?.startsWith('@cf/'), 'BERN_MODEL ontbreekt')
  const raw = value('BERN_MODEL_OPTIONS')
  const deployed = raw ? JSON.parse(raw) : {}
  // De opties die het testharnas gebruikt (tests/model-options.ts); max_tokens beperkt de Worker zelf, dus die telt hier niet mee
  const { max_tokens: _testTokens, ...tested } = (MODEL_OPTIONS[model!] ?? {}) as Record<string, unknown>
  const { max_tokens: _deployedTokens, ...live } = deployed as Record<string, unknown>
  void _testTokens
  void _deployedTokens
  assert.deepEqual(live, tested, `de opties in wrangler.toml wijken af van tests/model-options.ts voor ${model}`)
})

test('wrangler.toml: reservemodel is een ander model en zijn opties horen bij hem, niet bij het hoofdmodel', () => {
  const main = value('BERN_MODEL')
  const reserve = value('BERN_FALLBACK_MODEL')
  assert.ok(reserve?.startsWith('@cf/'), 'BERN_FALLBACK_MODEL ontbreekt')
  assert.notEqual(reserve, main, 'het reservemodel moet een ander model zijn dan het hoofdmodel')
  const raw = value('BERN_FALLBACK_MODEL_OPTIONS')
  const deployed = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>
  const { max_tokens: _t, ...tested } = (MODEL_OPTIONS[reserve!] ?? {}) as Record<string, unknown>
  const { max_tokens: _d, ...live } = deployed
  void _t
  void _d
  assert.deepEqual(live, tested, `de opties van het reservemodel in wrangler.toml wijken af van tests/model-options.ts voor ${reserve}`)
  // De opties van het hoofdmodel (bv. enable_thinking voor Gemma) mogen niet in de opties van het reservemodel terechtkomen
  assert.ok(!JSON.stringify(deployed).includes('enable_thinking') || /gemma/.test(reserve!), 'opties van een ander model in het reservemodel')
})

test('wrangler.toml: geen onbewerkte plaatshouders meer', () => {
  assert.ok(!toml.includes('VERVANG'), 'er staat nog een plaatshouder in wrangler.toml')
})
