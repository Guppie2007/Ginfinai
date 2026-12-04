import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSystemPrompt } from '../src/prompt.ts'

/** De systeeminstructie in src/prompt.ts moet regel voor regel overeenkomen met SPEC §11 (docs/bern/SPEC.md) */
test('SPEC §11 en src/prompt.ts lopen niet uit elkaar', () => {
  const spec = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'bern', 'SPEC.md'), 'utf8').replace(/\r\n/g, '\n')
  const block = /## 11\. Systeeminstructie[^\n]*\n\n```\n([\s\S]*?)\n```/.exec(spec)?.[1]
  assert.ok(block, 'codeblok van §11 niet gevonden')
  const prompt = buildSystemPrompt('KENNIS')
  const specLines = block.split('\n').filter((l) => l.trim() && !l.startsWith('{KENNISBLOK') && !l.startsWith(' automatisch') && !/^ ?aanpak, regio, talen/.test(l))
  const missing = specLines.filter((l) => !prompt.includes(l))
  assert.deepEqual(missing, [], 'regels uit de SPEC die in prompt.ts ontbreken of afwijken')
  // andersom: de SPEC-onderdelen van de prompt (alles vóór "Technische afspraken") staan ook in de SPEC
  const spec_part = prompt.split('\n\nTechnische afspraken')[0].replace('KENNIS', '').split('\n').filter((l) => l.trim())
  const extra = spec_part.filter((l) => !block.includes(l))
  assert.deepEqual(extra, [], 'regels in prompt.ts die niet in SPEC §11 staan')
})
