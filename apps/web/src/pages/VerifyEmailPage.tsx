import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthShell } from '../components/AuthShell'
import { Alert } from '../components/Alert'
import { useAuth } from '../auth/AuthProvider'

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const { user, emailVerified, resendVerification, refreshSession } = useAuth()

  const email = params.get('email') ?? user?.email ?? ''
  const sent = params.get('sent') === '1'
  const [message, setMessage] = useState<string | null>(
    sent ? 'We sent a verification link to your inbox.' : null,
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onResend() {
    if (!email) {
      setError('Enter the email you signed up with on the sign-up page.')
      return
    }
    setBusy(true)
    setError(null)
    const result = await resendVerification(email)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage('A fresh verification link has been sent.')
  }

  async function onRefresh() {
    setBusy(true)
    setError(null)
    await refreshSession()
    setBusy(false)
    setMessage('Status refreshed. If the link was opened, you can continue.')
  }

  return (
    <AuthShell
      title={emailVerified ? 'Email verified' : 'Verify your email'}
      subtitle={
        emailVerified
          ? 'Your account is ready. You can start creating groups.'
          : 'We need to confirm that this email belongs to you.'
      }
      footer={
        <p className="muted">
          {emailVerified ? (
            <Link to="/app">Go to dashboard</Link>
          ) : (
            <>
              Wrong address? <Link to="/signup">Sign up again</Link>
            </>
          )}
        </p>
      }
    >
      {message ? <Alert tone="info">{message}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}

      {email ? (
        <p className="muted">
          Sent to <strong>{email}</strong>
        </p>
      ) : null}

      {emailVerified ? (
        <Link className="btn btn-primary" to="/app">
          Open dashboard
        </Link>
      ) : (
        <div className="stack">
          <button className="btn btn-primary" type="button" onClick={onRefresh} disabled={busy}>
            {busy ? 'Checking...' : "I've verified my email"}
          </button>
          <button className="btn btn-ghost" type="button" onClick={onResend} disabled={busy || !email}>
            Resend verification email
          </button>
          {import.meta.env.DEV ? (
            <p className="muted small">
              Local development: open{' '}
              <a href="http://127.0.0.1:54324" target="_blank" rel="noreferrer">
                Mailpit
              </a>{' '}
              to read the verification email.
            </p>
          ) : null}
        </div>
      )}
    </AuthShell>
  )
}
