import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

type ApiState =
  | { state: 'checking' }
  | { state: 'ok'; userId: string }
  | { state: 'error' }

type MeResponse = {
  data?: { userId?: string }
}

export function DashboardPage() {
  const { session, user, profile, emailVerified, signOut, refreshProfile } = useAuth()
  const [api, setApi] = useState<ApiState>({ state: 'checking' })
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    let active = true

    async function checkApi() {
      if (!session) return

      try {
        const response = await fetch('/api/v1/me', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const body = (await response.json()) as MeResponse
        if (active) {
          setApi({ state: 'ok', userId: body.data?.userId ?? 'unknown' })
        }
      } catch {
        if (active) setApi({ state: 'error' })
      }
    }

    void checkApi()
    return () => {
      active = false
    }
  }, [session])

  async function onSignOut() {
    setSigningOut(true)
    await signOut()
  }

  return (
    <main className="dashboard">
      <header className="dashboard-header">
        <Link to="/" className="brand">
          SplitIt
        </Link>
        <button className="btn btn-ghost" type="button" onClick={onSignOut} disabled={signingOut}>
          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </header>

      <section className="card">
        <p className="eyebrow">Your account</p>
        <h1>
          {profile?.display_name ?? user?.email ?? 'Your account'}
        </h1>
        <p className="muted">{profile?.email ?? user?.email}</p>

        <div className="badge-row">
          <span className={`badge ${emailVerified ? 'badge-success' : 'badge-warning'}`}>
            {emailVerified ? 'Email verified' : 'Email not verified'}
          </span>
          <span className="badge">INR</span>
          <span className="badge">{profile?.timezone ?? 'Asia/Kolkata'}</span>
        </div>

        {!profile ? (
          <div className="section">
            <p className="muted">
              Your profile is still being created. Refresh in a moment.
            </p>
            <button className="btn btn-ghost" type="button" onClick={() => void refreshProfile()}>
              Refresh profile
            </button>
          </div>
        ) : null}

        {!emailVerified ? (
          <p className="muted small">
            Verify your email from the link sent to your inbox before adding
            groups or expenses.
          </p>
        ) : null}
      </section>

      <section className="card">
        <h2>API connection</h2>
        {api.state === 'checking' ? (
          <p className="muted">Checking the Hono API...</p>
        ) : api.state === 'ok' ? (
          <p className="positive">Authenticated as {api.userId}</p>
        ) : (
          <div>
            <p className="muted">
              The API is not reachable. In a second terminal run{' '}
              <code>npm run dev:api</code>, then reload.
            </p>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Groups</h2>
        <p className="muted">
          Groups, friends and expenses arrive in the next milestones. The
          database schema and Row Level Security are already in place.
        </p>
      </section>
    </main>
  )
}
