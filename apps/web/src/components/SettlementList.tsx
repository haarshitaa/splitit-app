import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Avatar } from './Avatar'
import { Alert } from './Alert'
import {
  confirmSettlement,
  disputeSettlement,
  listGroupSettlements,
  voidSettlement,
} from '../lib/settlements'
import { listFriendSettlements } from '../lib/friendDetail'
import { formatDate, formatInr } from '../lib/format'

type SettlementListProps = {
  meId: string
  groupId?: string
  friendId?: string
}

const statusLabel: Record<string, string> = {
  pending: 'Pending confirmation',
  confirmed: 'Recipient confirmed',
  disputed: 'Disputed',
  voided: 'Voided',
}

export function SettlementList({ meId, groupId, friendId }: SettlementListProps) {
  const queryClient = useQueryClient()
  const friendMode = Boolean(friendId)
  const settlements = useQuery({
    queryKey: friendMode ? ['friend-settlements', meId, friendId] : ['settlements', groupId],
    queryFn: () =>
      friendMode
        ? listFriendSettlements(meId, friendId!)
        : listGroupSettlements(groupId!),
  })

  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function refresh() {
    if (friendMode) {
      await queryClient.invalidateQueries({ queryKey: ['friend-settlements', meId, friendId] })
      await queryClient.invalidateQueries({ queryKey: ['friend-detail'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
      await queryClient.invalidateQueries({ queryKey: ['friends', meId] })
    } else {
      await queryClient.invalidateQueries({ queryKey: ['settlements', groupId] })
      await queryClient.invalidateQueries({ queryKey: ['group', groupId] })
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
    }
  }

  const confirmMutation = useMutation({
    mutationFn: confirmSettlement,
    onSuccess: async () => {
      setNotice('Settlement confirmed.')
      setError(null)
      await refresh()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const disputeMutation = useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      disputeSettlement(input.id, input.reason),
    onSuccess: async () => {
      setNotice('Settlement disputed.')
      setError(null)
      await refresh()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const voidMutation = useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      voidSettlement(input.id, input.reason),
    onSuccess: async () => {
      setNotice('Settlement voided.')
      setError(null)
      await refresh()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  if (settlements.isLoading) {
    return <p className="muted">Loading settlements...</p>
  }
  if (settlements.isError) {
    return <Alert>Could not load settlements.</Alert>
  }
  if (!settlements.data || settlements.data.length === 0) {
    return <p className="muted">No settlements recorded yet.</p>
  }

  return (
    <div className="stack-tight">
      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <ul className="list">
        {settlements.data.map(({ settlement, from, to }) => {
          const isParty =
            settlement.from_user_id === meId || settlement.to_user_id === meId
          const isRecorder = settlement.recorded_by === meId
          const recorderName =
            settlement.recorded_by === settlement.from_user_id
              ? from?.display_name
              : to?.display_name
          const counterparty = settlement.from_user_id === meId ? to : from

          function onDispute() {
            const reason = window.prompt('Why are you disputing this settlement?')
            if (!reason) return
            disputeMutation.mutate({ id: settlement.id, reason })
          }

          function onVoid() {
            const reason = window.prompt('Reason for voiding this settlement?')
            if (!reason) return
            voidMutation.mutate({ id: settlement.id, reason })
          }

          return (
            <li key={settlement.id} className="settlement-row">
              <div className="list-row">
                <Avatar
                  name={from?.display_name ?? 'Payer'}
                  url={from?.avatar_url}
                  size={30}
                />
                <div className="list-row-main">
                  <strong>
                    {from?.display_name ?? 'Someone'} → {to?.display_name ?? 'someone'}
                  </strong>
                  <span className="muted small">
                    {formatDate(settlement.settled_on)} · {settlement.method}
                    {recorderName ? ` · reported by ${recorderName}` : ''}
                  </span>
                </div>
                <span>{formatInr(settlement.amount_minor)}</span>
                <span className={`badge status-${settlement.status}`}>
                  {statusLabel[settlement.status] ?? settlement.status}
                </span>
              </div>

              {isParty && settlement.status !== 'voided' ? (
                <div className="settlement-actions">
                  {settlement.status === 'pending' && !isRecorder ? (
                    <button
                      className="btn btn-primary btn-small"
                      type="button"
                      onClick={() => confirmMutation.mutate(settlement.id)}
                      disabled={confirmMutation.isPending}
                    >
                      Confirm received
                    </button>
                  ) : null}
                  {settlement.status === 'pending' && !isRecorder ? (
                    <button
                      className="btn btn-ghost btn-small"
                      type="button"
                      onClick={onDispute}
                      disabled={disputeMutation.isPending}
                    >
                      Dispute
                    </button>
                  ) : null}
                  {settlement.status === 'confirmed' && !isRecorder ? (
                    <button
                      className="btn btn-ghost btn-small"
                      type="button"
                      onClick={onDispute}
                      disabled={disputeMutation.isPending}
                    >
                      Dispute
                    </button>
                  ) : null}
                  <button
                    className="btn btn-ghost btn-small"
                    type="button"
                    onClick={onVoid}
                    disabled={voidMutation.isPending}
                  >
                    Void
                  </button>
                </div>
              ) : null}

              {settlement.status === 'disputed' && settlement.dispute_reason ? (
                <p className="small negative">“{settlement.dispute_reason}”</p>
              ) : null}
              {settlement.verification === 'recipient_confirmed' ? (
                <p className="muted small">
                  Confirmed by {counterparty?.display_name ?? 'the counterparty'} as received.
                  This is not a bank verification.
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
