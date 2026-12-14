import { EMAIL_RE, oneLine, str } from '../../lib/leadMail.ts'
import { BUDGET_INDEX, SUBJECT_INDEX } from '../../lib/intake.ts'

/** Tooldefinities voor Workers AI (OpenAI-formaat) en validatie van de argumenten die het model teruggeeft */

const SERVICES = ['w0', 'w1', 'w2', 'a0', 'a1', 'a2', 'onbekend'] as const
const LANGS = ['nl', 'en', 'fr'] as const

export const TOOL_NAMES = ['prefill_contact_form', 'send_lead'] as const
export type ToolName = (typeof TOOL_NAMES)[number]

export const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'prefill_contact_form',
      description:
        'Vult het contactformulier op de pagina in. De bezoeker kijkt na en verstuurt zelf. Gebruik dit als de bezoeker liever zelf verstuurt.',
      parameters: {
        type: 'object',
        properties: {
          subject: { type: 'string', enum: Object.keys(SUBJECT_INDEX), description: 'Onderwerp van het formulier (weglaten als onduidelijk).' },
          budget: { type: 'string', enum: Object.keys(BUDGET_INDEX), description: 'Budgetkeuze van de bezoeker (weglaten tenzij die het zelf zei). Geen bedragen.' },
          message: { type: 'string', description: 'Samenvatting van de vraag, in de taal van de bezoeker, in de ik-vorm van de bezoeker.' },
        },
        required: ['message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'send_lead',
      description:
        'Stuurt de aanvraag per e-mail naar Gerben. ALLEEN na een duidelijk ja van de bezoeker op de getoonde samenvatting, met naam en e-mail of telefoon die de bezoeker zelf gaf.',
      parameters: {
        type: 'object',
        properties: {
          language: { type: 'string', enum: [...LANGS], description: 'Taal van het gesprek.' },
          name: { type: 'string' },
          email: { type: 'string' },
          phone: { type: 'string' },
          business: { type: 'string', description: 'Soort zaak en regio.' },
          goal: { type: 'string', description: 'Wat het moet opleveren.' },
          service: { type: 'string', enum: [...SERVICES], description: 'w0 nieuwe website, w1 site vernieuwen, w2 onderhoud, a0 Offerte onderweg, a1 Mailbox die meedenkt, a2 AI op maat.' },
          budget: { type: 'string', description: 'Zoals de bezoeker het zei, of "weet nog niet".' },
          timing: { type: 'string' },
          summary: { type: 'string', description: 'Samenvatting in 2 tot 4 zinnen.' },
          consent: { type: 'boolean', description: 'true enkel na een duidelijk ja van de bezoeker.' },
        },
        required: ['name', 'summary', 'consent'],
      },
    },
  },
] as const

export type PrefillArgs = { subject?: string; budget?: string; message: string }

export function validatePrefill(raw: unknown): PrefillArgs | null {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const message = str(a.message, 2000)
  if (!message) return null
  const subject = typeof a.subject === 'string' && a.subject in SUBJECT_INDEX ? a.subject : undefined
  const budget = typeof a.budget === 'string' && a.budget in BUDGET_INDEX ? a.budget : undefined
  return { message, subject, budget }
}

export type LeadArgs = {
  language: (typeof LANGS)[number]
  name: string
  email: string
  phone: string
  business: string
  goal: string
  service: (typeof SERVICES)[number]
  budget: string
  timing: string
  summary: string
}

export type LeadCheck = { ok: true; lead: LeadArgs } | { ok: false; reason: string }

const digits = (s: string) => s.replace(/\D/g, '')

/**
 * Valideert send_lead. Naast de vorm controleren we dat naam en e-mail/telefoon echt door de bezoeker
 * in het gesprek getypt zijn (`visitorText`): zo kan het model geen adres verzinnen of overnemen.
 */
export function validateLead(raw: unknown, visitorText: string): LeadCheck {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (a.consent !== true) return { ok: false, reason: 'no_consent' }
  const name = oneLine(str(a.name, 120))
  const email = oneLine(str(a.email, 200))
  const phone = oneLine(str(a.phone, 40))
  const summary = str(a.summary, 1500)
  if (!name || !summary) return { ok: false, reason: 'missing_fields' }
  if (!email && digits(phone).length < 8) return { ok: false, reason: 'no_contact' }
  if (email && !EMAIL_RE.test(email)) return { ok: false, reason: 'bad_email' }

  const lower = visitorText.toLowerCase()
  if (email && !lower.includes(email.toLowerCase())) return { ok: false, reason: 'email_not_in_conversation' }
  if (phone && !digits(visitorText).includes(digits(phone))) return { ok: false, reason: 'phone_not_in_conversation' }
  if (!name.split(/\s+/).some((p) => p.length >= 2 && lower.includes(p.toLowerCase()))) return { ok: false, reason: 'name_not_in_conversation' }

  const service = SERVICES.find((s) => s === a.service) ?? 'onbekend'
  const language = LANGS.find((l) => l === a.language) ?? 'nl'
  return {
    ok: true,
    lead: {
      language,
      name,
      email,
      phone,
      business: oneLine(str(a.business, 300)),
      goal: oneLine(str(a.goal, 400)),
      service,
      budget: oneLine(str(a.budget, 100)),
      timing: oneLine(str(a.timing, 200)),
      summary,
    },
  }
}
