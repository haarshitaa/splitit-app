import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { Avatar } from '../components/Avatar'
import { SettlementList } from '../components/SettlementList'
import { SettleUpDialog } from '../components/SettleUpDialog'
import { useState } from 'react'
import { loadFriendDetail } from '../lib/friendDetail'
import { formatDate, formatInr } from '../lib/format'

export function FriendDetailPage() {
  const { friendId } = useParams<{ friendId: string }>()
  const { user, profile } = useAuth()
  const [settleOpen, setSettleOpen] = useState(false)

  const detail = useQuery({
    queryKey: ['friend-detail', user?.id, friendId],
    queryFn: () => loadFriendDetail(user!.id, friendId!),
    enabled: Boolean(user && friendId),
  })

  if (detail.isLoading) {
    return <div className="page"><p className="muted">Loading friend...</p></div>
  }
  if (detail.isError || !detail.data || !user) {
    return (
      <div className="page page-narrow">
        <Alert>This person is not an accepted friend.</Alert>
        <Link className="btn btn-ghost" to="/app/friends">Back to friends</Link>
      </div>
    )
  }

  const { friend, balanceMinor, expenses } = detail.data
  const net = balanceMinor

  const profiles = new Map([
    [
      friend.id,
      friend,
    ],
    [
      user.id,
      {
        id: user.id,
        display_name: profile?.display_name ?? 'You',
        avatar_url: profile?.avatar_url ?? null,
        created_at: profile?.created_at ?? new Date().toISOString(),
      },
    ],
  ])

  const balances = [
    { user_id: user.id, net_minor: net },
    { user_id: friend.id, net_minor: -net },
  ]

  return (
    <div className="page">
      <header className="page-header">
        <div className="friend-header">
          <Avatar name={friend.display_name} url={friend.avatar_url} size={54} />
          <div>
            <p className="eyebrow">Friend</p>
            <h1>{friend.display_name}</h1>
            <p className={net === 0 ? 'muted' : net > 0 ? 'positive' : 'negative'}>
              {net === 0 ? 'All settled up' : net > 0 ? `Owes you ${formatInr(net)}` : `You owe ${formatInr(-net)}`}
            </p>
          </div>
        </div>
        <div className="form-actions">
          <Link
            className="btn btn-primary"
            to={`/app/friends/${friend.id}/expenses/new`}
          >
            Add expense
          </Link>
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => setSettleOpen(true)}
          >
            Settle up
          </button>
        </div>
      </header>

      <section className="card">
        <div className="section-heading">
          <h2>Direct expenses</h2>
          <Link to="/app/friends" className="small">All friends</Link>
        </div>
        {expenses.length === 0 ? (
          <p className="muted">No direct expenses yet.</p>
        ) : (
          <ul className="list">
            {expenses.map(({ expense, payers, profiles: payerProfiles }) => {
              const payerNames = payers
                .map((payer) => payerProfiles.get(payer.user_id)?.display_name ?? 'Someone')
                .join(', ')
              return (
                <li key={expense.id} className="list-row">
                  <div className="list-row-main">
                    <strong>
                      <Link to={`/app/expenses/${expense.id}`}>{expense.description}</Link>
                    </strong>
                    <span className="muted small">
                      {formatDate(expense.expense_date)} · Paid by {payerNames || 'someone'}
                    </span>
                  </div>
                  <span>{formatInr(expense.amount_minor)}</span>
                </li>
              )
            })}
          </ul>
        )}
        <p className="muted small">
          Group expenses between you two are included in the balance above but
          are listed inside their groups.
        </p>
      </section>

      <section className="card">
        <h2>Settlements</h2>
        <SettlementList meId={user.id} friendId={friend.id} />
      </section>

      {settleOpen ? (
        <SettleUpDialog
          groupId={null}
          title="SplitIt"
          members={[{ user_id: user.id }, { user_id: friend.id }]}
          profiles={profiles}
          balances={balances}
          meId={user.id}
          onClose={() => setSettleOpen(false)}
        />
      ) : null}
    </div>
  )
}
