import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthShell } from '../components/AuthShell'
import { Alert } from '../components/Alert'
import { TextField } from '../components/TextField'
import { useAuth } from '../auth/AuthProvider'

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await requestPasswordReset(email.trim())
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setSubmitted(true)
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we will send a reset link if an account exists."
      footer={
        <p className="muted">
          Remembered it? <Link to="/login">Back to sign in</Link>
        </p>
      }
    >
      {submitted ? (
        <>
          <Alert tone="success">
            If an account exists for {email}, a reset link is on its way.
          </Alert>
          {import.meta.env.DEV ? (
            <p className="muted small">
              Local development: check{' '}
              <a href="http://127.0.0.1:54324" target="_blank" rel="noreferrer">
                Mailpit
              </a>
              .
            </p>
          ) : null}
        </>
      ) : (
        <form className="stack" onSubmit={onSubmit}>
          {error ? <Alert>{error}</Alert> : null}
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Sending...' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
