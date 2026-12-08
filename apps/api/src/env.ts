export interface Env {
  SUPABASE_URL: string
  SUPABASE_PUBLISHABLE_KEY: string
  SUPABASE_SECRET_KEY?: string
  SUPABASE_JWKS_URL?: string
  APP_ORIGIN?: string
  ENVIRONMENT?: string
  INTERNAL_CRON_SECRET?: string
}
