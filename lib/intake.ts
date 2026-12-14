/**
 * "Snelle aanvraag": de vragen en het opbouwen van de samenvatting. Eén bron voor het
 * contactformulier (components/QuickRequest.tsx) en Bern (bern/, fase 3).
 *
 * Bewust zonder afhankelijkheden en zonder bedragen. De teksten komen uit de vertaalbestanden
 * (home.json, contact.intake); hier staat alleen de structuur.
 */

export type StepId = 'need' | 'languages' | 'extras' | 'hosting' | 'timing'

export type IntakeStep = { id: StepId; multi: boolean; options: readonly string[] }

export const INTAKE_STEPS: readonly IntakeStep[] = [
  { id: 'need', multi: false, options: ['website', 'redesign', 'ai', 'maintenance'] },
  { id: 'languages', multi: false, options: ['1', '2', '3'] },
  { id: 'extras', multi: true, options: ['booking', 'shop', 'blog', 'integrations'] },
  { id: 'hosting', multi: false, options: ['yes', 'no', 'unsure'] },
  { id: 'timing', multi: false, options: ['asap', '3months', 'later', 'unsure'] },
]

/** Antwoorden: per stap de gekozen optie(s). Een lege lijst betekent "niet beantwoord". */
export type IntakeAnswers = Record<StepId, string[]>

export const emptyAnswers = (): IntakeAnswers => ({ need: [], languages: [], extras: [], hosting: [], timing: [] })

export const hasAnswers = (a: IntakeAnswers) => INTAKE_STEPS.some((s) => a[s.id].length > 0)

/** Een optie aan- of uitzetten (enkelvoudig: zelfde optie nogmaals = wissen) */
export function toggleAnswer(a: IntakeAnswers, step: IntakeStep, option: string): IntakeAnswers {
  const current = a[step.id]
  const on = current.includes(option)
  const next = step.multi ? (on ? current.filter((o) => o !== option) : [...current, option]) : on ? [] : [option]
  return { ...a, [step.id]: next }
}

/** Welke dienst uit de site bij de keuze "Wat hebt u nodig?" hoort (ids uit home.json, services.web/ai) */
export const NEED_SERVICE: Record<string, string> = {
  website: 'w0',
  redesign: 'w1',
  ai: 'a2',
  maintenance: 'w2',
}

/** Teksten voor de samenvatting; de aanroeper haalt ze uit de vertaling van de bezoeker */
export type IntakeCopy = {
  title: string
  stepLabel: (id: StepId) => string
  optionLabel: (id: StepId, option: string) => string
}

/** De samenvatting zoals ze in het berichtveld komt: titel, dan één regel per beantwoorde vraag */
export function buildSummary(a: IntakeAnswers, copy: IntakeCopy): string {
  const lines = INTAKE_STEPS.filter((s) => a[s.id].length > 0).map(
    (s) => `- ${copy.stepLabel(s.id)}: ${a[s.id].map((o) => copy.optionLabel(s.id, o)).join(', ')}`
  )
  return lines.length ? [copy.title, ...lines].join('\n') : ''
}

/**
 * Samenvatting aan een bestaand bericht toevoegen zonder iets te overschrijven.
 * Staat een eerder ingevoegde samenvatting nog onaangeroerd in het bericht, dan wordt die vervangen
 * (zodat nogmaals klikken na een andere keuze niet twee blokken geeft). Anders komt ze eronder.
 */
export function mergeSummary(message: string, summary: string, previous: string): string {
  if (!summary) return message
  if (previous && message.includes(previous)) return message.replace(previous, summary)
  if (message.includes(summary)) return message
  const base = message.replace(/\s+$/, '')
  return base ? `${base}\n\n${summary}` : summary
}

/** Onderwerpen van het contactformulier (volgorde van contact.subjects in home.json), voor de formulier-tool van Bern */
export const SUBJECT_INDEX: Record<string, number> = { website: 0, redesign: 1, ai: 2, maintenance: 3, advice: 4, other: 5 }

/** Budgetkeuzes van het contactformulier (volgorde van contact.budgets in home.json); Bern kent de bedragen niet */
export const BUDGET_INDEX: Record<string, number> = { small: 0, middle: 1, large: 2, unsure: 3 }
