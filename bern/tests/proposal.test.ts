import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KNOWLEDGE } from '../src/knowledge.generated.ts'
import { buildSystemPrompt } from '../src/prompt.ts'
import { AMOUNT_RE } from './checks.ts'
import { applyProposal, loadProposal } from './proposal.ts'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'prompt-proposals')
const files = readdirSync(dir).filter((f) => f.endsWith('.json'))

test('promptvoorstellen: elk onderdeel past nog op de huidige prompt, zonder bedragen', () => {
  assert.ok(files.length > 0, 'geen voorstellen gevonden')
  const base = buildSystemPrompt(KNOWLEDGE)
  for (const f of files) {
    const p = loadProposal(join(dir, f))
    const { prompt, applied } = applyProposal(base, p, true)
    assert.equal(applied.length, p.items.length, `${f}: niet alle onderdelen toegepast`)
    assert.ok(!AMOUNT_RE.test(prompt.replace(KNOWLEDGE, '')), `${f}: bedrag of tarief in het voorstel`)
    assert.ok(prompt.includes('Technische afspraken') && prompt.includes('Je bent Bern'), `${f}: de prompt is beschadigd`)
    assert.ok(prompt.length < base.length + 2500, `${f}: voegt meer dan 2.500 tekens toe (kost bij elke beurt invoertokens)`)
  }
})

test('promptvoorstel: een onderdeel dat niet meer past geeft een fout in plaats van stil half toe te passen', () => {
  assert.throws(() => applyProposal('iets anders', { name: 'x', items: [{ id: 'a', find: 'bestaat niet', replace: 'y' }] }), /staat niet/)
})
