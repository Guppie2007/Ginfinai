/**
 * Het echte Workers AI-verbruik van het account vandaag (UTC), uit de GraphQL-analytics van Cloudflare
 * (dataset aiInferenceAdaptiveGroups, veld totalNeurons). De gratis hoeveelheid is 10.000 neuronen per UTC-dag voor het héle account:
 * ook andere tests, `wrangler dev` met echte AI en later de live Bern tellen mee. Een test die alleen zijn eigen verbruik telt,
 * kan dus over de grens gaan.
 *
 * De analytics lopen enkele minuten achter. Daarom wordt in eval.ts altijd het grootste van "analytics" en "begin + eigen verbruik" gebruikt.
 */

const GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql'

const QUERY =
  'query($acc: String!, $d: Date!) { viewer { accounts(filter: {accountTag: $acc}) { ' +
  'aiInferenceAdaptiveGroups(limit: 1000, filter: {date: $d}) { sum { totalNeurons } } } } }'

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/** Neuronen die dit account vandaag (UTC) heeft verbruikt, of null als dat niet op te vragen is (geen rechten, netwerkfout) */
export async function neuronsUsedToday(account: string, token: string, date = new Date().toISOString().slice(0, 10), fetchFn: FetchLike = fetch as unknown as FetchLike): Promise<number | null> {
  try {
    const res = await fetchFn(GRAPHQL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { acc: account, d: date } }),
    })
    const j = (await res.json()) as { errors?: unknown[] | null; data?: { viewer?: { accounts?: { aiInferenceAdaptiveGroups?: { sum?: { totalNeurons?: number } }[] }[] } } }
    if (!res.ok || (j.errors && j.errors.length)) return null
    const groups = j.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups
    if (!Array.isArray(groups)) return null
    return groups.reduce((n, g) => n + (g.sum?.totalNeurons ?? 0), 0)
  } catch {
    return null
  }
}

export const FREE_DAILY = 10_000

/**
 * Hoeveel neuronen deze run nog mag verbruiken.
 *  - requested: wat de aanroeper wil (--budget)
 *  - ceiling:   het plafond voor het totale accountverbruik van de dag (standaard 9.000 van de 10.000 gratis)
 *  - used:      echt verbruik van het account vandaag, of null als onbekend
 * Is het verbruik onbekend, dan geldt een voorzichtige bovengrens (unknownCap): andere activiteit kan al veel hebben gebruikt.
 */
export function runBudget(o: { requested: number; ceiling: number; used: number | null; unknownCap?: number }): { budget: number; note: string } {
  if (o.used === null) {
    const cap = Math.min(o.requested, o.unknownCap ?? 4000)
    return { budget: cap, note: `verbruik van het account vandaag onbekend (analytics niet bereikbaar): voorzichtige bovengrens van ${cap} neuronen` }
  }
  const room = Math.max(0, o.ceiling - o.used)
  return {
    budget: Math.min(o.requested, room),
    note: `account heeft vandaag al ${Math.round(o.used)} van ${FREE_DAILY} neuronen verbruikt; plafond voor het accountverbruik ${o.ceiling}, dus ruimte voor deze run: ${Math.round(room)}`,
  }
}

/**
 * Ruimte die nu nog over is, gegeven wat de analytics melden en wat deze run zelf al verbruikte. Neemt het grootste van
 * "analytics nu" en "analytics bij het begin + eigen verbruik", omdat de analytics achterlopen.
 */
export function roomNow(o: { ceiling: number; usedAtStart: number | null; usedNow: number | null; spent: number }): number | null {
  if (o.usedAtStart === null && o.usedNow === null) return null
  const known = Math.max(o.usedNow ?? 0, (o.usedAtStart ?? 0) + o.spent)
  return Math.max(0, o.ceiling - known)
}
