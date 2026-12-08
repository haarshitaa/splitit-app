import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import type { Context, Next } from 'hono'
import type { Env } from './env'

export type AppEnv = {
  Bindings: Env
  Variables: {
    userId: string
    claims: JWTPayload
  }
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

function jwksFor(supabaseUrl: string) {
  const key = new URL('/auth/v1/.well-known/jwks.json', supabaseUrl).toString()
  const existing = jwksCache.get(key)
  if (existing) return existing

  const jwks = createRemoteJWKSet(new URL(key))
  jwksCache.set(key, jwks)
  return jwks
}

function unauthorized(c: Context<AppEnv>, message: string) {
  return c.json(
    {
      error: {
        code: 'UNAUTHENTICATED',
        message,
      },
    },
    401,
  )
}

export async function requireAuth(c: Context<AppEnv>, next: Next) {
  if (!c.env.SUPABASE_URL) {
    return c.json(
      { error: { code: 'CONFIG_ERROR', message: 'SUPABASE_URL is not configured.' } },
      500,
    )
  }

  const header = c.req.header('authorization')
  if (!header?.startsWith('Bearer ')) {
    return unauthorized(c, 'Missing bearer token.')
  }

  const token = header.slice('Bearer '.length).trim()
  if (!token) return unauthorized(c, 'Missing bearer token.')

  try {
    const issuer = new URL('/auth/v1', c.env.SUPABASE_URL).toString()
    const { payload } = await jwtVerify(token, jwksFor(c.env.SUPABASE_URL), {
      issuer,
      audience: 'authenticated',
      clockTolerance: 60,
    })

    if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
      return unauthorized(c, 'Token has no subject.')
    }

    c.set('userId', payload.sub)
    c.set('claims', payload)
    await next()
  } catch {
    return unauthorized(c, 'Invalid or expired session.')
  }
}
