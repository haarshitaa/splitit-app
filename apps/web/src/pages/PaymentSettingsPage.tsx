import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { TextField } from '../components/TextField'
import { getPaymentDetails, savePaymentDetails } from '../lib/settlements'

export function PaymentSettingsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const details = useQuery({
    queryKey: ['payment-details', user?.id],
    queryFn: () => getPaymentDetails(user!.id),
    enabled: Boolean(user),
  })

  const [upiId, setUpiId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (details.data) setUpiId(details.data.upi_id ?? '')
  }, [details.data])

  const mutation = useMutation({
    mutationFn: (value: string) => savePaymentDetails(value),
    onSuccess: async () => {
      setNotice('Payment details saved.')
      setError(null)
      await queryClient.invalidateQueries({ queryKey: ['payment-details', user?.id] })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice(null)
    setError(null)
    mutation.mutate(upiId.trim())
  }

  return (
    <div className="page page-narrow">
      <header className="page-header">
        <div>
          <p className="eyebrow">Payment details</p>
          <h1>Your UPI ID</h1>
          <p className="muted">
            Optional. It is shown only to accepted friends and group co-members
            so they can pay you.
          </p>
        </div>
      </header>

      <form className="card stack" onSubmit={onSubmit}>
        {error ? <Alert>{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}
        <TextField
          id="upiId"
          label="UPI ID"
          value={upiId}
          onChange={(event) => setUpiId(event.target.value)}
          placeholder="name@bank"
          hint="Examples: name@okhdfcbank, name@okicici, name@paytm"
        />
        <div className="alert alert-info">
          SplitIt never asks for your UPI PIN. Payments happen in your own UPI
          app. A recorded payment is user-reported, not bank-verified.
        </div>
        <div className="form-actions">
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => mutation.mutate('')}
            disabled={mutation.isPending || !upiId}
          >
            Remove UPI ID
          </button>
          <button className="btn btn-primary" type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save UPI ID'}
          </button>
        </div>
      </form>

      <Link className="btn btn-ghost" to="/app">
        Back to dashboard
      </Link>
    </div>
  )
}
