import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthShell } from '../components/AuthShell'
import { Alert } from '../components/Alert'
import { TextField } from '../components/TextField'
import { useAuth } from '../auth/AuthProvider'

type LocationState = { message?: string } | null

export function LoginPage() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()

  const rawNext = params.get('next') ?? '/app'
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/app'
  const stateMessage = (location.state as LocationState)?.message

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    const result = await signIn(email.trim(), password)
    setSubmitting(false)
    if (result.error) {
      setError(result.error)
      return
    }
    navigate(next, { replace: true })
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to see your groups and balances."
      footer={
        <p className="muted">
          New to SplitIt? <Link to="/signup">Create an account</Link>
        </p>
      }
    >
      {stateMessage ? <Alert tone="success">{stateMessage}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}

      <form className="stack" onSubmit={onSubmit}>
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
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Your password"
        />
        <div className="form-row-between">
          <Link to="/forgot-password" className="small">
            Forgot password?
          </Link>
        </div>
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <p className="muted small">
        Email verification is required before using groups and expenses.
      </p>
    </AuthShell>
  )
}
