import { Hono } from 'hono'
import { requireAuth, type AppEnv } from './auth'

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

export default app
