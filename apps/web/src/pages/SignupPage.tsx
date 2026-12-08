import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthShell } from '../components/AuthShell'
import { Alert } from '../components/Alert'
import { TextField } from '../components/TextField'
import { useAuth } from '../auth/AuthProvider'

export function SignupPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (password.length < 12) {
      setError('Use a password of at least 12 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    const result = await signUp({
      email: email.trim(),
      password,
      displayName: displayName.trim(),
    })
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }

    if (result.needsConfirmation) {
      navigate(
        `/verify-email?email=${encodeURIComponent(email.trim())}&sent=1`,
        { replace: true },
      )
      return
    }
    navigate('/app', { replace: true })
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Use your email address. You will verify it before adding expenses."
      footer={
        <p className="muted">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      }
    >
      {error ? <Alert>{error}</Alert> : null}

      <form className="stack" onSubmit={onSubmit}>
        <TextField
          id="displayName"
          label="Display name"
          autoComplete="name"
          required
          maxLength={80}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          placeholder="How friends will see you"
        />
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
        <TextField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          hint="At least 12 characters. A passphrase is ideal."
        />
        <TextField
          id="confirmPassword"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="muted small">
        By creating an account you agree to keep balances respectful and accurate.
      </p>
    </AuthShell>
  )
}
