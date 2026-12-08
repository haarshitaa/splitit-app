import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthShell } from '../components/AuthShell'
import { Alert } from '../components/Alert'
import { TextField } from '../components/TextField'
import { FullPageLoader } from '../components/FullPageLoader'
import { useAuth } from '../auth/AuthProvider'

export function ResetPasswordPage() {
  const { session, loading, updatePassword, signOut } = useAuth()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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

    setBusy(true)
    const result = await updatePassword(password)
    if (result.error) {
      setBusy(false)
      setError(result.error)
      return
    }

    await signOut()
    setBusy(false)
    navigate('/login', {
      replace: true,
      state: { message: 'Password updated. Sign in with your new password.' },
    })
  }

  if (loading) return <FullPageLoader label="Checking reset link..." />

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Recovery links expire. If this one is invalid, request a new email."
      footer={
        <p className="muted">
          <Link to="/forgot-password">Request another link</Link>
        </p>
      }
    >
      {!session ? (
        <Alert>
          This reset link is invalid or has expired. Request a new one from the
          forgot-password page.
        </Alert>
      ) : (
        <form className="stack" onSubmit={onSubmit}>
          {error ? <Alert>{error}</Alert> : null}
          <TextField
            id="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            hint="At least 12 characters."
          />
          <TextField
            id="confirmPassword"
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Updating...' : 'Update password'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
