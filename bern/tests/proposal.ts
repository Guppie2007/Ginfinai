/**
 * Promptvoorstellen (bern/prompt-proposals/*.json) toepassen op de bestaande systeeminstructie, zodat een voorstel
 * gemeten kan worden vóór het in src/prompt.ts en SPEC §11 wordt overgenomen:
 *
 *   npm run bern:eval -- --proposal=bern/prompt-proposals/v4.2-doorvragen-en-ai-uitleg.json [--proposal-all]
 *
 * Standaard telt alleen wat niet als "optional" gemarkeerd is; --proposal-all neemt ook de optionele items mee.
 * Een item waarvan de "find"-tekst niet meer in de prompt staat, geeft een fout: een voorstel dat niet meer past mag niet stil
 * half toegepast worden.
 */
import { readFileSync } from 'node:fs'

/** status: 'doorgevoerd' = staat al in src/prompt.ts, 'afgewezen' = niet doorvoeren, 'vervangen' = was doorgevoerd en is door een nieuwere tekst vervangen; zonder status = nog open */
export type ProposalItem = { id: string; find: string; replace: string; optional?: boolean; status?: 'doorgevoerd' | 'afgewezen' | 'vervangen'; reden?: string; note?: string; anker?: string }
// anker: een herkenningszin uit `replace` waarmee de test controleert dat een doorgevoerd onderdeel nog in de prompt staat, ook als er later
// een andere regel midden in is bijgekomen (dan staat `replace` niet meer als aaneengesloten tekst in de prompt)
export type Proposal = { name: string; status?: string; items: ProposalItem[] }

export function loadProposal(path: string): Proposal {
  return JSON.parse(readFileSync(path, 'utf8')) as Proposal
}

export function applyProposal(prompt: string, proposal: Proposal, includeOptional = false): { prompt: string; applied: string[] } {
  let out = prompt
  const applied: string[] = []
  for (const item of proposal.items) {
    // Reeds doorgevoerde onderdelen staan al in de prompt; afgewezen onderdelen worden nooit toegepast; optionele alleen op verzoek
    if (item.status) continue
    if (item.optional && !includeOptional) continue
    if (!out.includes(item.find)) throw new Error(`voorstel "${item.id}": de tekst die vervangen moet worden staat niet (meer) in de prompt`)
    out = out.replace(item.find, () => item.replace)
    applied.push(item.id)
  }
  return { prompt: out, applied }
}
