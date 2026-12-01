import type { NextApiRequest, NextApiResponse } from 'next'
import { getCloudflareContext } from '@opennextjs/cloudflare'

/**
 * Contactformulier -> e-mail naar Gerben.
 *
 * Op Cloudflare: via Cloudflare Email Service (binding `EMAIL` in wrangler.jsonc).
 *   - Het domein ginfinai.be moet onboarded zijn (Email Service > Email Sending > Onboard Domain).
 *   - De ontvangers moeten geverifieerde bestemmingsadressen zijn (gratis op Workers Free).
 * Elders (Vercel, lokaal met `next dev`): via Resend als RESEND_API_KEY gezet is.
 *
 * Omgevingsvariabelen:
 *   CONTACT_TO      ontvangers, gescheiden door komma's (standaard info@ginfinai.be)
 *   CONTACT_FROM    afzender, bv. "GinfinAI website <formulier@ginfinai.be>"
 *   RESEND_API_KEY  alleen nodig buiten Cloudflare
 *
 * Kan er niet verstuurd worden, dan antwoordt de route met 503 of 502; het formulier toont dan
 * een foutmelding met een knop die het bericht in het e-mailprogramma opent.
 */

type EmailBinding = {
  send(message: {
    from: string | { email: string; name: string }
    to: string[]
    replyTo?: string
    subject: string
    text: string
  }): Promise<{ messageId: string }>
}

/** De Email Service-binding als de route op Cloudflare draait, anders null */
function cloudflareEmail(): EmailBinding | null {
  try {
    const env = getCloudflareContext().env as unknown as { EMAIL?: EmailBinding }
    return env.EMAIL ?? null
  } catch {
    return null
  }
}

/** "Naam <adres>" of "adres" -> { email, name } */
function parseFrom(v: string): { email: string; name: string } {
  const m = v.match(/^\s*(.*?)\s*<([^>]+)>\s*$/)
  return m ? { name: m[1] || 'GinfinAI', email: m[2].trim() } : { name: 'GinfinAI website', email: v.trim() }
}

/** Belgisch gsm-nummer (04xx of +32 4xx) -> wa.me-link, anders null */
function whatsappLink(phone: string): string | null {
  const d = phone.replace(/[^\d+]/g, '').replace(/^00/, '+')
  const intl = d.startsWith('+32') ? d.slice(1) : d.startsWith('0') ? '32' + d.slice(1) : ''
  return /^324\d{8}$/.test(intl) ? `https://wa.me/${intl}` : null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
// Voor velden die in een e-mailkop (onderwerp) terechtkomen: geen regeleinden toelaten
const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ')

// Eenvoudige rate limit per IP (in het geheugen van één serverinstantie: remt misbruik, is geen harde garantie).
// Voor een harde limiet: Vercel Firewall rate limiting of Upstash Ratelimit.
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5
const hits = new Map<string, number[]>()
const limited = (ip: string) => {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 1000) for (const [k, v] of hits) if (now - v[v.length - 1] >= WINDOW_MS) hits.delete(k)
  return recent.length > MAX_PER_WINDOW
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'method_not_allowed' })
  }

  // Op Cloudflare zet het netwerk zelf `cf-connecting-ip` (niet te vervalsen door de bezoeker);
  // `x-forwarded-for` kan de bezoeker zelf meegeven en is dus pas de terugval (Vercel, lokaal).
  const cfIp = req.headers['cf-connecting-ip']
  const fwd = req.headers['x-forwarded-for']
  const ip =
    (Array.isArray(cfIp) ? cfIp[0] : cfIp)?.trim() ||
    (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'onbekend'
  if (limited(ip)) {
    res.setHeader('Retry-After', String(WINDOW_MS / 1000))
    return res.status(429).json({ error: 'too_many_requests' })
  }

  const b = (req.body || {}) as Record<string, unknown>

  // Honeypot ingevuld: doen alsof het gelukt is, niets versturen
  if (str(b.website, 200)) return res.status(200).json({ ok: true })

  const name = oneLine(str(b.name, 120))
  const email = oneLine(str(b.email, 200))
  const message = str(b.message, 5000)
  const company = str(b.company, 120)
  const phone = str(b.phone, 40)
  const subject = oneLine(str(b.subject, 80))
  const budget = str(b.budget, 40)

  if (!name || !EMAIL.test(email) || !message) {
    return res.status(400).json({ error: 'invalid' })
  }

  const to = (process.env.CONTACT_TO || 'info@ginfinai.be')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)
  const from = process.env.CONTACT_FROM || 'GinfinAI website <formulier@ginfinai.be>'
  const mailSubject = `GinfinAI · ${subject || 'nieuw bericht'} · ${name}`

  // Bovenaan: alles om meteen te antwoorden
  const wa = phone ? whatsappLink(phone) : null
  const text = [
    `Naam: ${name}`,
    `E-mail: ${email} (mailto:${email})`,
    phone ? `Telefoon: ${phone} (tel:${phone.replace(/[^\d+]/g, '')})` : null,
    wa ? `Antwoord via WhatsApp: ${wa}` : null,
    company ? `Bedrijf: ${company}` : null,
    subject ? `Onderwerp: ${subject}` : null,
    budget ? `Budget: ${budget}` : null,
    '',
    message,
    '',
    '—',
    'Verstuurd via het contactformulier op ginfinai.be. "Beantwoorden" gaat rechtstreeks naar de bezoeker.',
  ]
    .filter((l): l is string => typeof l === 'string')
    .join('\n')

  // 1. Cloudflare Email Service
  const binding = cloudflareEmail()
  if (binding) {
    try {
      await binding.send({ from: parseFrom(from), to, replyTo: email, subject: mailSubject, text })
      return res.status(200).json({ ok: true })
    } catch (e) {
      console.error('contact: Email Service', (e as { code?: string }).code, (e as Error).message)
      return res.status(502).json({ error: 'send_failed' })
    }
  }

  // 2. Resend (buiten Cloudflare)
  const key = process.env.RESEND_API_KEY
  if (!key) return res.status(503).json({ error: 'not_configured' })

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, reply_to: email, subject: mailSubject, text }),
    })
    if (!r.ok) return res.status(502).json({ error: 'send_failed' })
    return res.status(200).json({ ok: true })
  } catch {
    return res.status(502).json({ error: 'send_failed' })
  }
}
