/**
 * Opmaak van de aanvraagmail naar Gerben. Gedeeld door het contactformulier (pages/api/contact.ts)
 * en Bern (bern/, fase 3), zodat beide exact dezelfde mail sturen.
 *
 * Bewust zonder afhankelijkheden (geen Next.js, geen Cloudflare-types): pure functies die ook in
 * een losse Worker gebundeld kunnen worden.
 */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Invoer inkorten en trimmen; geen tekst wordt dan een lege string */
export const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Voor velden die in een e-mailkop (onderwerp) terechtkomen: geen regeleinden toelaten */
export const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ')

/** "a@x.be, b@y.be" -> ['a@x.be', 'b@y.be'] (komma-gescheiden CONTACT_TO) */
export function parseRecipients(value: string | undefined, fallback = 'info@ginfinai.be'): string[] {
  return (value || fallback)
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)
}

/** "Naam <adres>" of "adres" -> { email, name } */
export function parseFrom(v: string, defaultName = 'GinfinAI website'): { email: string; name: string } {
  const m = v.match(/^\s*(.*?)\s*<([^>]+)>\s*$/)
  return m ? { name: m[1] || 'GinfinAI', email: m[2].trim() } : { name: defaultName, email: v.trim() }
}

/** Belgisch gsm-nummer (04xx of +32 4xx) -> wa.me-link, anders null */
export function whatsappLink(phone: string): string | null {
  const d = phone.replace(/[^\d+]/g, '').replace(/^00/, '+')
  const intl = d.startsWith('+32') ? d.slice(1) : d.startsWith('0') ? '32' + d.slice(1) : ''
  return /^324\d{8}$/.test(intl) ? `https://wa.me/${intl}` : null
}

export type Lead = {
  /** 'form' = contactformulier, 'bern' = doorgestuurd door Bern */
  source: 'form' | 'bern'
  name: string
  /** Leeg als de bezoeker enkel een telefoonnummer gaf (alleen bij Bern) */
  email: string
  phone?: string
  company?: string
  /** Onderwerp (formulier) of dienst (Bern) */
  subject?: string
  budget?: string
  /** Formulier: het bericht. Bern: de samenvatting van 2 tot 4 zinnen. */
  message: string
  /** Alleen Bern */
  business?: string
  goal?: string
  timing?: string
  language?: string
}

export type LeadMail = { subject: string; text: string }

/** Bovenaan alles om meteen te antwoorden: naam, e-mail, telefoon, WhatsApp */
function contactLines(l: Lead): (string | null)[] {
  const wa = l.phone ? whatsappLink(l.phone) : null
  return [
    `Naam: ${l.name}`,
    l.email ? `E-mail: ${l.email} (mailto:${l.email})` : null,
    l.phone ? `Telefoon: ${l.phone} (tel:${l.phone.replace(/[^\d+]/g, '')})` : null,
    wa ? `Antwoord via WhatsApp: ${wa}` : null,
  ]
}

export function leadMail(l: Lead): LeadMail {
  const join = (lines: (string | null)[]) => lines.filter((x): x is string => typeof x === 'string').join('\n')

  if (l.source === 'bern') {
    return {
      subject: `Bern · nieuwe aanvraag · ${l.subject || 'onbekend'} · ${l.name}`,
      text: join([
        ...contactLines(l),
        l.business ? `Zaak: ${l.business}` : null,
        l.subject ? `Dienst: ${l.subject}` : null,
        '',
        l.message,
        '',
        l.goal ? `Doel: ${l.goal}` : null,
        l.budget ? `Budget: ${l.budget}` : null,
        l.timing ? `Timing: ${l.timing}` : null,
        l.language ? `Taal van het gesprek: ${l.language}` : null,
        '',
        '—',
        'Doorgestuurd door Bern, de AI-assistent op ginfinai.be, na akkoord van de bezoeker. "Beantwoorden" gaat rechtstreeks naar de bezoeker.',
      ]),
    }
  }

  return {
    subject: `GinfinAI · ${l.subject || 'nieuw bericht'} · ${l.name}`,
    text: join([
      ...contactLines(l),
      l.company ? `Bedrijf: ${l.company}` : null,
      l.subject ? `Onderwerp: ${l.subject}` : null,
      l.budget ? `Budget: ${l.budget}` : null,
      '',
      l.message,
      '',
      '—',
      'Verstuurd via het contactformulier op ginfinai.be. "Beantwoorden" gaat rechtstreeks naar de bezoeker.',
    ]),
  }
}
