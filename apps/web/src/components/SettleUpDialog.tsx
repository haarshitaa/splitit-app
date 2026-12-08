import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { buildUpiUri } from '@splitit/shared'
import type { GroupBalance, PublicProfile } from '../lib/data'
import { formatInr, parseRupeesToPaise, paiseToInput } from '../lib/format'
import {
  getPaymentDetails,
  recordSettlement,
  type SettlementMethod,
} from '../lib/settlements'
import { Alert } from './Alert'
import { Avatar } from './Avatar'

type Direction = 'i_paid' | 'they_paid'

type SettleMember = { user_id: string }

type SettleUpDialogProps = {
  groupId: string | null
  title: string
  members: SettleMember[]
  profiles: Map<string, PublicProfile>
  balances: GroupBalance[]
  meId: string
  onClose: () => void
}

const METHODS: { value: SettlementMethod; label: string }[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

function todayInput(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
}

export function SettleUpDialog({
  groupId,
  title,
  members: allMembers,
  profiles,
  balances,
  meId,
  onClose,
}: SettleUpDialogProps) {
  const queryClient = useQueryClient()
  const members = allMembers.filter((member) => member.user_id !== meId)
  const myNet = balances.find((balance) => balance.user_id === meId)?.net_minor ?? 0
  const netFor = (userId: string) =>
    balances.find((balance) => balance.user_id === userId)?.net_minor ?? 0

  const suggestedOther =
    members.find((member) => (myNet < 0 ? netFor(member.user_id) > 0 : netFor(member.user_id) < 0)) ??
    members[0]

  const [direction, setDirection] = useState<Direction>(myNet < 0 ? 'i_paid' : 'they_paid')
  const [otherId, setOtherId] = useState(suggestedOther?.user_id ?? '')
  const [amount, setAmount] = useState(() => {
    if (!suggestedOther) return ''
    const otherNet = netFor(suggestedOther.user_id)
    const suggestion = Math.min(Math.abs(myNet), Math.abs(otherNet)) || Math.abs(myNet)
    return suggestion > 0 ? paiseToInput(suggestion) : ''
  })
  const [method, setMethod] = useState<SettlementMethod>('upi')
  const [date, setDate] = useState(todayInput())
  const [note, setNote] = useState('')
  const [reference] = useState(
    () => `SPLITIT${Date.now().toString(36).toUpperCase()}`,
  )
  const [error, setError] = useState<string | null>(null)

  const fromId = direction === 'i_paid' ? meId : otherId
  const toId = direction === 'i_paid' ? otherId : meId
  const recipient = profiles.get(toId)
  const recipientName = recipient?.display_name ?? 'Recipient'

  const paymentDetails = useQuery({
    queryKey: ['payment-details', toId],
    queryFn: () => getPaymentDetails(toId),
    enabled: Boolean(toId),
  })

  const amountMinor = parseRupeesToPaise(amount)

  const upiUri = useMemo(() => {
    const upiId = paymentDetails.data?.upi_id
    if (!upiId || amountMinor == null || amountMinor <= 0) return null
    try {
      return buildUpiUri({
        vpa: upiId,
        payeeName: paymentDetails.data?.payee_name ?? recipientName,
        amountMinor,
        note: note || `SplitIt ${title}`,
        reference,
      })
    } catch {
      return null
    }
  }, [paymentDetails.data, amountMinor, note, recipientName, reference, title])

  const mutation = useMutation({
    mutationFn: async () => {
      if (!otherId) throw new Error('Choose the other person.')
      if (amountMinor == null || amountMinor <= 0) throw new Error('Enter a valid amount.')
      return recordSettlement({
        groupId,
        fromUserId: fromId,
        toUserId: toId,
        amountMinor,
        method,
        settledOn: date,
        note: note.trim() || undefined,
        payerReference: reference,
      })
    },
    onSuccess: async () => {
      if (groupId) {
        await queryClient.invalidateQueries({ queryKey: ['group', groupId] })
        await queryClient.invalidateQueries({ queryKey: ['groups'] })
        await queryClient.invalidateQueries({ queryKey: ['settlements', groupId] })
      }
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
      await queryClient.invalidateQueries({ queryKey: ['friends', meId] })
      await queryClient.invalidateQueries({ queryKey: ['friend-detail'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-settlements'] })
      onClose()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  function copyUpi() {
    const upiId = paymentDetails.data?.upi_id
    if (!upiId) return
    void navigator.clipboard.writeText(upiId)
  }

  function changeOther(nextId: string) {
    setOtherId(nextId)
    const otherNet = netFor(nextId)
    const suggestion = Math.min(Math.abs(myNet), Math.abs(otherNet)) || Math.abs(myNet)
    setAmount(suggestion > 0 ? paiseToInput(suggestion) : '')
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Settle up">
      <div className="modal">
        <div className="section-heading">
          <h2>Settle up</h2>
          <button className="btn btn-ghost btn-small" type="button" onClick={onClose}>
            Close
          </button>
        </div>

        {error ? <Alert>{error}</Alert> : null}

        <div className="stack">
          <div className="field">
            <label htmlFor="settleDirection">Direction</label>
            <select
              id="settleDirection"
              className="input"
              value={direction}
              onChange={(event) => setDirection(event.target.value as Direction)}
            >
              <option value="i_paid">I paid someone</option>
              <option value="they_paid">Someone paid me</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="settleOther">Person</label>
            <select
              id="settleOther"
              className="input"
              value={otherId}
              onChange={(event) => changeOther(event.target.value)}
            >
              {members.map((member) => {
                const profile = profiles.get(member.user_id)
                const net = netFor(member.user_id)
                return (
                  <option key={member.user_id} value={member.user_id}>
                    {profile?.display_name ?? 'Member'} ({net === 0 ? 'settled' : formatInr(net)})
                  </option>
                )
              })}
            </select>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="settleAmount">Amount (INR)</label>
              <input
                id="settleAmount"
                className="input"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="field">
              <label htmlFor="settleDate">Date</label>
              <input
                id="settleDate"
                className="input"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="settleMethod">Method</label>
            <select
              id="settleMethod"
              className="input"
              value={method}
              onChange={(event) => setMethod(event.target.value as SettlementMethod)}
            >
              {METHODS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="settleNote">Note (optional)</label>
            <input
              id="settleNote"
              className="input"
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Dinner share"
            />
          </div>
        </div>

        <div className="upi-panel">
          <div className="upi-panel-main">
            <p className="muted small">
              Paying <strong>{recipientName}</strong>
            </p>
            {paymentDetails.isLoading ? (
              <p className="muted small">Loading payment details...</p>
            ) : paymentDetails.data?.upi_id ? (
              <>
                <div className="upi-id-row">
                  <Avatar name={recipientName} url={recipient?.avatar_url} size={30} />
                  <code>{paymentDetails.data.upi_id}</code>
                  <button className="btn btn-ghost btn-small" type="button" onClick={copyUpi}>
                    Copy UPI ID
                  </button>
                </div>
                {upiUri ? (
                  <a className="btn btn-primary btn-small" href={upiUri}>
                    Open UPI app
                  </a>
                ) : null}
                <p className="muted small">
                  SplitIt cannot detect whether the payment happened. Record it
                  after returning.
                </p>
              </>
            ) : (
              <p className="muted small">
                {recipientName} has not saved a UPI ID. Record the payment manually.
              </p>
            )}
          </div>
          {upiUri ? (
            <div className="upi-qr">
              <QRCodeSVG value={upiUri} size={170} includeMargin />
            </div>
          ) : null}
        </div>

        <div className="alert alert-info">
          Recording a settlement updates balances immediately. It is
          <strong> user-reported</strong>; the other person may confirm or dispute.
          It is never a bank-verified payment.
        </div>

        <div className="form-actions">
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || !otherId}
          >
            {mutation.isPending ? 'Recording...' : 'Record payment'}
          </button>
        </div>
      </div>
    </div>
  )
}
