/**
 * Het echte Workers AI-verbruik van het account vandaag (UTC), uit de GraphQL-analytics van Cloudflare
 * (dataset aiInferenceAdaptiveGroups, veld totalNeurons). De gratis hoeveelheid is 10.000 neuronen per UTC-dag voor het héle account:
 * ook andere tests, `wrangler dev` met echte AI en later de live Bern tellen mee. Een test die alleen zijn eigen verbruik telt,
 * kan dus over de grens gaan.
 *
 * Twee lessen uit de praktijk (12 december 2026):
 *  - De query met een filter op `date` liep na afloop van een run minstens een half uur achter (6.180 terwijl er 8.852 verbruikt was); de query per
 *    vijf minuten (`datetimeFiveMinutes`) was wél volledig. Daarom gebruiken we de laatste.
 *  - Ook die kan achterlopen. Daarom houdt het harnas daarnaast een eigen administratie bij van wat het vandaag verbruikte (`ledger`), en telt
 *    het grootste van beide.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'

const GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql'

const QUERY =
  'query($acc: String!, $from: DateTime!, $to: DateTime!) { viewer { accounts(filter: {accountTag: $acc}) { ' +
  'aiInferenceAdaptiveGroups(limit: 10000, filter: {datetime_geq: $from, datetime_lt: $to}) { dimensions { datetimeFiveMinutes } sum { totalNeurons } } } } }'

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/** Begin en einde van een UTC-dag als ISO-tijdstippen */
export function dayRange(date: string): { from: string; to: string } {
  const start = new Date(`${date}T00:00:00Z`)
  return { from: start.toISOString(), to: new Date(start.getTime() + 24 * 3600 * 1000).toISOString() }
}

/** Neuronen die dit account op die UTC-dag (standaard vandaag) heeft verbruikt, of null als dat niet op te vragen is (geen rechten, netwerkfout) */
export async function neuronsUsedToday(account: string, token: string, date = new Date().toISOString().slice(0, 10), fetchFn: FetchLike = fetch as unknown as FetchLike): Promise<number | null> {
  try {
    const { from, to } = dayRange(date)
    const res = await fetchFn(GRAPHQL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { acc: account, from, to } }),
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
 * Verbruik van het account vandaag bij de start van een run: de analytics PLUS wat dit harnas in de laatste 45 minuten verbruikte (de administratie).
 * Optellen en niet het grootste nemen: die recente runs staan nog niet in de analytics. Binnen die 45 minuten kan een run al deels in de analytics
 * staan en dubbel meetellen; dat is de veilige kant op. Zijn de analytics onbereikbaar, dan telt alleen de administratie (of onbekend als die leeg is).
 */
export function usedAtStart(analytics: number | null, ledger: number): number | null {
  if (analytics === null) return ledger > 0 ? ledger : null
  return analytics + ledger
}

/**
 * Eigen administratie: per UTC-dag het verbruik van runs van dit harnas (op deze machine), zodat opeenvolgende runs elkaar meetellen terwijl de analytics
 * nog achterlopen. Een administratie telt maar zolang de analytics het verbruik nog niet kunnen hebben ingehaald (LEDGER_MAX_AGE_MS na de laatste run, gemeten
 * vertraging van de analytics ≤ ±25 minuten): daarna zijn de analytics betrouwbaarder, want onze eigen schatting valt hoger uit dan het echte verbruik
 * (op 17 december 8.910 geschat tegen 8.304 echt) en zou anders de hele dag onnodig ruimte afsluiten.
 */
export type Ledger = { date: string; spent: number; at?: number }

export const LEDGER_MAX_AGE_MS = 45 * 60 * 1000

export function readLedger(path: string, date: string, now = Date.now(), maxAgeMs = LEDGER_MAX_AGE_MS): number {
  try {
    if (!existsSync(path)) return 0
    const l = JSON.parse(readFileSync(path, 'utf8')) as Ledger
    if (l.date !== date || !Number.isFinite(l.spent)) return 0
    // Zonder tijdstip (oud formaat): het tijdstip waarop het bestand voor het laatst is geschreven
    const at = typeof l.at === 'number' ? l.at : statSync(path).mtimeMs
    if (now - at > maxAgeMs) return 0
    return l.spent
  } catch {
    return 0
  }
}

export function addToLedger(path: string, date: string, spent: number, now = Date.now()): void {
  // Een verlopen administratie (de analytics hebben haar al ingehaald) begint opnieuw: alleen wat nog niet in de analytics kan staan telt
  const total = readLedger(path, date, now) + Math.max(0, spent)
  writeFileSync(path, JSON.stringify({ date, spent: Math.round(total), at: now } satisfies Ledger))
}

/**
 * Hoeveel neuronen deze run nog mag verbruiken.
 *  - requested: wat de aanroeper wil (--budget)
 *  - ceiling:   het plafond voor het totale accountverbruik van de dag (standaard 9.000 van de 10.000 gratis)
 *  - used:      verbruik van het account vandaag (grootste van analytics en eigen administratie), of null als beide onbekend zijn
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
