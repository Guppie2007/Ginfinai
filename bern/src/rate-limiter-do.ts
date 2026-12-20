import { DurableObject } from 'cloudflare:workers'

/**
 * Teller per sleutel (bv. "chat:<ip>"): een glijdend venster. Eén Durable Object per sleutel, opslag wordt
 * automatisch gewist zodra het venster voorbij is (alarm). Er worden geen IP-adressen bewaard buiten die tijd.
 */
export class RateLimiter extends DurableObject {
  async hit(limit: number, windowMs: number): Promise<{ ok: boolean; retryAfter: number }> {
    const now = Date.now()
    const times = ((await this.ctx.storage.get<number[]>('t')) ?? []).filter((t) => now - t < windowMs)
    if (times.length >= limit) return { ok: false, retryAfter: Math.max(1, Math.ceil((times[0] + windowMs - now) / 1000)) }
    times.push(now)
    await this.ctx.storage.put('t', times)
    await this.ctx.storage.setAlarm(now + windowMs)
    return { ok: true, retryAfter: 0 }
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll()
  }
}
