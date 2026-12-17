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
const base = buildSystemPrompt(KNOWLEDGE)

test('promptvoorstellen: openstaande onderdelen passen nog op de huidige prompt, zonder bedragen', () => {
  assert.ok(files.length > 0, 'geen voorstellen gevonden')
  for (const f of files) {
    const p = loadProposal(join(dir, f))
    const open = { ...p, items: p.items.filter((i) => !i.status) }
    const { prompt, applied } = applyProposal(base, open, true)
    assert.equal(applied.length, open.items.length, `${f}: niet alle openstaande onderdelen toegepast`)
    assert.ok(!AMOUNT_RE.test(prompt.replace(KNOWLEDGE, '')), `${f}: bedrag of tarief in het voorstel`)
    assert.ok(prompt.includes('Technische afspraken') && prompt.includes('Je bent Bern'), `${f}: de prompt is beschadigd`)
    assert.ok(prompt.length < base.length + 2500, `${f}: voegt meer dan 2.500 tekens toe (kost bij elke beurt invoertokens)`)
  }
})

test('promptvoorstellen: doorgevoerde onderdelen staan echt in de prompt, afgewezen onderdelen niet', () => {
  for (const f of files) {
    for (const item of loadProposal(join(dir, f)).items) {
      if (item.status === 'doorgevoerd') assert.ok(base.includes(item.anker ?? item.replace), `${f} · ${item.id}: als doorgevoerd gemarkeerd maar de tekst staat niet in src/prompt.ts`)
      if (item.status === 'vervangen') {
        assert.ok(!base.includes(item.replace), `${f} · ${item.id}: als vervangen gemarkeerd maar de oude tekst staat nog in src/prompt.ts`)
        assert.ok(item.reden, `${f} · ${item.id}: vervangen zonder reden`)
      }
      if (item.status === 'afgewezen') {
        assert.ok(!base.includes(item.replace), `${f} · ${item.id}: als afgewezen gemarkeerd maar de tekst staat toch in src/prompt.ts`)
        assert.ok(item.reden, `${f} · ${item.id}: afgewezen zonder reden`)
      }
    }
  }
})

test('promptvoorstel: een onderdeel dat niet meer past geeft een fout in plaats van stil half toe te passen', () => {
  assert.throws(() => applyProposal('iets anders', { name: 'x', items: [{ id: 'a', find: 'bestaat niet', replace: 'y' }] }), /staat niet/)
})
