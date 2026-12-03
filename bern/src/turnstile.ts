import type { Env } from './env.ts'

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/**
 * Cloudflare Turnstile, altijd server-side gecontroleerd (token is 300 s geldig en eenmalig).
 * Zonder TURNSTILE_SECRET weigert Bern alles (veilig bij een vergeten instelling); lokaal testen kan met TURNSTILE_DISABLED=1.
 */
export async function verifyTurnstile(env: Env, token: unknown, ip: string): Promise<boolean> {
  if (env.TURNSTILE_DISABLED === '1') return true
  if (!env.TURNSTILE_SECRET) {
    console.error('bern: TURNSTILE_SECRET ontbreekt, verzoek geweigerd')
    return false
  }
  if (typeof token !== 'string' || !token || token.length > 2048) return false
  try {
    const body = new FormData()
    body.set('secret', env.TURNSTILE_SECRET)
    body.set('response', token)
    if (ip) body.set('remoteip', ip)
    const r = await fetch(VERIFY_URL, { method: 'POST', body })
    const j = (await r.json()) as { success?: boolean }
    return j.success === true
  } catch (e) {
    console.error('bern: Turnstile-controle mislukt', (e as Error).message)
    return false
  }
}
