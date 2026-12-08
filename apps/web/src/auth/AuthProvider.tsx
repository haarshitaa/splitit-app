import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { Database } from '@splitit/shared'
import { supabase } from '../lib/supabase'

type Profile = Database['public']['Tables']['profiles']['Row']

type ActionResult = { error: string | null }

type AuthContextValue = {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  emailVerified: boolean
  signIn: (email: string, password: string) => Promise<ActionResult>
  signUp: (input: {
    email: string
    password: string
    displayName: string
  }) => Promise<ActionResult & { needsConfirmation: boolean }>
  signOut: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<ActionResult>
  updatePassword: (password: string) => Promise<ActionResult>
  resendVerification: (email: string) => Promise<ActionResult>
  refreshProfile: () => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function friendlyAuthError(message: string): string {
  const normalized = message.toLowerCase()
  if (normalized.includes('invalid login credentials')) {
    return 'Email or password is incorrect.'
  }
  if (normalized.includes('email not confirmed')) {
    return 'Please verify your email before signing in.'
  }
  if (normalized.includes('user already registered')) {
    return 'An account with this email already exists.'
  }
  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (normalized.includes('password should be at least')) {
    return 'Password is too short. Use at least 12 characters.'
  }
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('Failed to load profile:', error.message)
      setProfile(null)
      return
    }
    setProfile(data)
  }, [])

  useEffect(() => {
    let active = true

    async function hydrate(nextSession: Session | null) {
      if (!active) return
      setSession(nextSession)
      if (nextSession?.user) {
        await loadProfile(nextSession.user.id)
      } else {
        setProfile(null)
      }
      if (active) setLoading(false)
    }

    void supabase.auth.getSession().then(({ data }) => hydrate(data.session))

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        void hydrate(nextSession)
      },
    )

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? friendlyAuthError(error.message) : null }
  }, [])

  const signUp = useCallback(
    async (input: { email: string; password: string; displayName: string }) => {
      const { data, error } = await supabase.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: { display_name: input.displayName },
          emailRedirectTo: `${window.location.origin}/verify-email`,
        },
      })

      return {
        error: error ? friendlyAuthError(error.message) : null,
        needsConfirmation: !data.session,
      }
    },
    [],
  )

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  const requestPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    return { error: error ? friendlyAuthError(error.message) : null }
  }, [])

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password })
    return { error: error ? friendlyAuthError(error.message) : null }
  }, [])

  const resendVerification = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/verify-email`,
      },
    })
    return { error: error ? friendlyAuthError(error.message) : null }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadProfile(session.user.id)
    }
  }, [loadProfile, session])

  const refreshSession = useCallback(async () => {
    const { data } = await supabase.auth.refreshSession()
    setSession(data.session)
    if (data.session?.user) {
      await loadProfile(data.session.user.id)
    }
  }, [loadProfile])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      emailVerified: Boolean(
        session?.user.email_confirmed_at || profile?.email_verified_at,
      ),
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      resendVerification,
      refreshProfile,
      refreshSession,
    }),
    [
      session,
      profile,
      loading,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      resendVerification,
      refreshProfile,
      refreshSession,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}
