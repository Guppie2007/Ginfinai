import { handle } from './handler.ts'
import type { Env } from './env.ts'

export { RateLimiter } from './rate-limiter-do.ts'

export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) => handle(request, env, ctx),
}
