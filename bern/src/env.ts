/** Bindings en variabelen van de Worker (zie wrangler.toml) */

export type AiLike = { run(model: string, inputs: unknown): Promise<unknown> }

export type EmailBinding = {
  send(message: {
    from: string | { email: string; name: string }
    to: string[]
    replyTo?: string
    subject: string
    text: string
  }): Promise<{ messageId: string }>
}

export type KvLike = {
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

export type RateLimiterStub = { hit(limit: number, windowMs: number): Promise<{ ok: boolean; retryAfter: number }> }

export type RateLimiterNamespace = {
  idFromName(name: string): unknown
  get(id: unknown): RateLimiterStub
}

export interface Env {
  AI: AiLike
  EMAIL: EmailBinding
  BERN_LOGS: KvLike
  RATE_LIMITER: RateLimiterNamespace
  /** Workers AI-model, bv. @cf/mistralai/mistral-small-3.1-24b-instruct */
  BERN_MODEL?: string
  /** Optioneel: JSON met extra modelparameters (bv. {"reasoning":{"effort":"low"}}) */
  BERN_MODEL_OPTIONS?: string
  /** Reservemodel: wordt één keer geprobeerd als BERN_MODEL faalt of niets teruggeeft vóór het eerste woord */
  BERN_FALLBACK_MODEL?: string
  /** Modelopties (JSON) die bij het reservemodel horen */
  BERN_FALLBACK_MODEL_OPTIONS?: string
  /** Kostenplafond: maximaal zoveel beurten per 24 uur voor de hele Worker (standaard 500) */
  DAILY_MAX_TURNS?: string
  CONTACT_TO?: string
  BERN_FROM?: string
  /** Komma-gescheiden lijst van toegelaten Origin-waarden */
  ALLOWED_ORIGINS?: string
  TURNSTILE_SECRET?: string
  /** "1" = Turnstile overslaan (alleen lokaal testen) */
  TURNSTILE_DISABLED?: string
}
