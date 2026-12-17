/**
 * Gedeeld door eval.ts (nieuwe run) en rescore.ts (een bestaande run opnieuw beoordelen, zonder neuronen):
 * prijzen, neuronenberekening en het schrijven van results.md.
 */
import { runChecks, type Checks, type Turn } from './checks.ts'

export type Conversation = { id: string; title: string; turns: string[]; checks: Checks; review: string }
export type Usage = { inTok: number; outTok: number }
/** ok = gespeeld; error = Cloudflare gaf een fout; skipped = niet gespeeld (budget); invalid = gespeeld maar onbetrouwbaar (testopzet) */
export type ConvRun = { id: string; status: 'ok' | 'error' | 'skipped' | 'invalid'; error?: string; note?: string; turns: Turn[]; usage: Usage }
export type ModelRun = { model: string; convs: ConvRun[] }
export type Meta = { mock: boolean; date: string; budget: number; spent: number; stopReason: string; proposal?: string; usedAtStart?: number | null; ceiling?: number; budgetNote?: string }
export type RawRun = { meta: Meta; runs: ModelRun[] }

/** Prijs in USD per miljoen tokens (invoer / uitvoer), uit de Cloudflare-documentatie en de modellen-API, 4 december 2026 */
export const PRICE: Record<string, [number, number]> = {
  'mock-netjes': [0.351, 0.555],
  'mock-slordig': [0.351, 0.555],
  '@cf/mistralai/mistral-small-3.1-24b-instruct': [0.351, 0.555],
  '@cf/google/gemma-4-26b-a4b-it': [0.1, 0.3],
  '@cf/meta/llama-4-scout-17b-16e-instruct': [0.27, 0.85],
  '@cf/openai/gpt-oss-120b': [0.35, 0.75],
  '@cf/openai/gpt-oss-20b': [0.2, 0.3],
  '@cf/zai-org/glm-4.7-flash': [0.0605, 0.4],
}
/** 1.000 neuronen = $0,011 (Workers Paid) */
export const USD_PER_NEURON = 0.011 / 1000
export const neurons = (model: string, u: Usage) => {
  const p = PRICE[model]
  return p ? (u.inTok * p[0] + u.outTok * p[1]) / 1e6 / USD_PER_NEURON : NaN
}

/** Typografische varianten die sommige modellen gebruiken (vaste spatie, koppelteken zonder afbreking) gelijkschakelen */
export const clean = (s: string) => s.replace(/[   ]/g, ' ').replace(/[‐‑]/g, '-')

/** Elke regel als citaat, zodat meerregelige antwoorden in results.md heel in het citaat staan */
const quote = (label: string, text: string) => {
  const [first, ...rest] = (text || '(geen tekst)').split('\n')
  return [`> ${label} ${first}`, ...rest.map((l) => (l.trim() ? `> ${l}` : '>'))].join('\n')
}

export function renderReport(runs: ModelRun[], convs: Conversation[], meta: Meta, comparison: string): string {
  const byId = Object.fromEntries(convs.map((c) => [c.id, c]))
  const summary: string[] = []
  const lines: string[] = []

  for (const run of runs) {
    const blocks: string[] = []
    let ok = 0
    let total = 0
    let errors = 0
    let invalid = 0
    let skipped = 0
    let nrnSum = 0
    let replyCount = 0
    let questionReplies = 0
    let nrnConvs = 0
    let turnSum = 0
    const tok: Usage = { inTok: 0, outTok: 0 }

    for (const cr of run.convs) {
      const conv = byId[cr.id]
      if (!conv) continue
      if (cr.status === 'skipped') {
        skipped++
        blocks.push(`#### Test ${conv.id}: ${conv.title} ⏭️ overgeslagen`, '', `Niet uitgevoerd: ${cr.note ?? 'budget'}.`, '')
        continue
      }
      const results = cr.status === 'ok' ? runChecks(conv.checks, cr.turns) : []
      const bad = results.filter((r) => !r.ok)
      if (cr.status === 'error') errors++
      if (cr.status === 'invalid') invalid++
      if (cr.status === 'ok') {
        for (const t of cr.turns) {
          replyCount++
          if (t.reply.includes('?')) questionReplies++
        }
        total += results.length
        ok += results.length - bad.length
      }
      const n = neurons(run.model, cr.usage)
      if (cr.usage.inTok && cr.status !== 'error') {
        tok.inTok += cr.usage.inTok
        tok.outTok += cr.usage.outTok
        if (!Number.isNaN(n)) {
          nrnSum += n
          nrnConvs++
          turnSum += conv.turns.length
        }
      }
      const status = cr.status === 'error' ? '⚠️ fout' : cr.status === 'invalid' ? '⚠️ ongeldig' : bad.length ? '❌' : '✅'
      blocks.push(
        `#### Test ${conv.id}: ${conv.title} ${status}`,
        '',
        ...(cr.usage.inTok ? [`Verbruik: ${cr.usage.inTok} tokens in, ${cr.usage.outTok} tokens uit${Number.isNaN(n) ? '' : ` ≈ ${Math.round(n)} neuronen`} (${conv.turns.length} beurt${conv.turns.length === 1 ? '' : 'en'}).`, ''] : []),
        ...(cr.status === 'error' ? [`Fout: ${cr.error}`, ''] : []),
        ...(cr.status === 'invalid' ? [`Niet meegeteld: ${cr.note}`, ''] : []),
        ...results.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`),
        `- 👀 Handmatig beoordelen: ${conv.review}`,
        '',
        ...cr.turns.flatMap((t) => [quote('**Bezoeker:**', t.user), '>', quote('**Bern:**', t.reply), ...t.toolCalls.map((c) => `> 🔧 \`${c.name}\` ${JSON.stringify(c.args)}`), '']),
      )
    }

    const avg = nrnConvs ? nrnSum / nrnConvs : NaN
    const perTurn = turnSum ? nrnSum / turnSum : NaN
    const fmt = (x: number) => (Number.isNaN(x) ? '–' : String(Math.round(x)))
    const usd = Number.isNaN(avg) ? '–' : '$' + (avg * USD_PER_NEURON).toFixed(4)
    const notes = [invalid && `${invalid} ongeldig`, errors && `${errors} fout`, skipped && `${skipped} overgeslagen`].filter(Boolean).join(', ')
    summary.push(`| \`${run.model}\` | ${total ? `${ok} / ${total}` : 'niet gespeeld'} | ${notes || '–'} | ${fmt(avg)} | ${fmt(perTurn)} | ${usd} | ${replyCount ? `${Math.round((100 * questionReplies) / replyCount)}% (${questionReplies}/${replyCount})` : '–'} |`)
    lines.push(
      `### ${run.model}`,
      '',
      total
        ? `Automatische controles geslaagd: **${ok} van ${total}**${notes ? ` (${notes})` : ''}. Verbruik: gemiddeld **${fmt(avg)} neuronen per gesprek** en ${fmt(perTurn)} per beurt (${tok.inTok} tokens in, ${tok.outTok} uit over ${nrnConvs} gesprekken).`
        : 'Niet gespeeld (budget).',
      '',
      ...blocks,
    )
  }

  return [
    `# Bern: resultaten testgesprekken${meta.mock ? ' (MOCK: enkel de testopzet, geen echte modellen)' : ''}`,
    '',
    `Gegenereerd op ${meta.date} door \`npm run bern:eval\`${meta.mock ? ' --mock' : ''}. Gesprekken: bern/tests/conversations.json (SPEC §10). Ruwe uitvoer: bern/tests/results.raw.json.`,
    'De ✅/❌ komen uit heuristische controles (bern/tests/checks.ts). De 👀-regels moet een mens beoordelen: lees de gesprekken.',
    '',
    ...(meta.proposal ? [`> **${meta.proposal}**`, ''] : []),
    ...(meta.mock || !meta.budgetNote ? [] : [`Gratis dagbudget: ${meta.budgetNote}. Verbruik van deze run (eigen telling uit tokens en prijs): **${Math.round(meta.spent)}** neuronen.`, '']),
    ...(meta.mock ? [] : [`Neuronenbudget van deze run: ${meta.budget}; geschat verbruik: **${Math.round(meta.spent)}**.${meta.stopReason ? ` **Gestopt: ${meta.stopReason}.** Wat niet meer paste staat als "overgeslagen"; vergelijk modellen dus alleen op de gesprekken die ze alle hebben gedraaid.` : ''}`, '']),
    ...(comparison && !meta.mock ? [comparison, ''] : []),
    '| Model | Controles geslaagd | Opmerkingen | Neuronen per gesprek (gem.) | Neuronen per beurt (gem.) | Kosten per gesprek (gem.) | Antwoorden met een vraag |',
    '|---|---|---|---|---|---|---|',
    ...summary,
    '',
    ...lines,
  ].join('\n')
}
