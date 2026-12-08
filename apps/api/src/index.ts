import { Hono } from 'hono'
import { requireAuth, type AppEnv } from './auth'
import type { Env } from './env'

const app = new Hono<AppEnv>()

app.get('/api/v1/health', (c) =>
  c.json({ status: 'ok', version: '0.1.0' }),
)

app.get('/api/v1/me', requireAuth, (c) => {
  const claims = c.get('claims')
  return c.json({
    data: {
      userId: c.get('userId'),
      email: typeof claims.email === 'string' ? claims.email : null,
      role: typeof claims.role === 'string' ? claims.role : null,
    },
  })
})

app.notFound((c) =>
  c.json({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404),
)

export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) =>
    app.fetch(request, env, ctx),
  async scheduled(_controller: ScheduledController, env: Env) {
    if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return
    try {
      await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/keepalive`, {
        method: 'POST',
        headers: {
          apikey: env.SUPABASE_PUBLISHABLE_KEY,
          'Content-Type': 'application/json',
        },
        body: '{}',
      })
    } catch {
      // Best-effort keep-alive; a failed run is retried by the next cron.
    }
  },
} satisfies ExportedHandler<Env>
