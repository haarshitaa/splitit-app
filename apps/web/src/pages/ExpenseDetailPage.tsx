import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { Avatar } from '../components/Avatar'
import { getGroupDetail } from '../lib/data'
import {
  deleteExpense,
  getExpenseDetail,
  getExpenseHistory,
} from '../lib/expenses'
import { categoryLabel, formatDate, formatInr } from '../lib/format'

export function ExpenseDetailPage() {
  const { expenseId } = useParams<{ expenseId: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const detail = useQuery({
    queryKey: ['expense', expenseId],
    queryFn: () => getExpenseDetail(expenseId!),
    enabled: Boolean(expenseId),
  })

  const group = useQuery({
    queryKey: ['group', detail.data?.expense.group_id],
    queryFn: () => getGroupDetail(detail.data!.expense.group_id!),
    enabled: Boolean(detail.data?.expense.group_id),
  })

  const history = useQuery({
    queryKey: ['expense-history', expenseId],
    queryFn: () => getExpenseHistory(expenseId!),
    enabled: Boolean(expenseId),
  })

  const deleteMutation = useMutation({
    mutationFn: () =>
      deleteExpense(detail.data!.expense.id, detail.data!.expense.version),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['expenses'] })
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
      if (detail.data?.expense.group_id) {
        await queryClient.invalidateQueries({
          queryKey: ['group', detail.data.expense.group_id],
        })
        navigate(`/app/groups/${detail.data.expense.group_id}`, { replace: true })
      } else {
        navigate('/app', { replace: true })
      }
    },
  })

  if (detail.isLoading) {
    return <div className="page"><p className="muted">Loading expense...</p></div>
  }
  if (detail.isError || !detail.data) {
    return (
      <div className="page page-narrow">
        <Alert>This expense does not exist or you cannot see it.</Alert>
      </div>
    )
  }

  const { expense, payers, participants, profiles, category } = detail.data
  const myRole = group.data?.members.find((member) => member.user_id === user?.id)?.role
  const canEdit =
    !expense.deleted_at &&
    (expense.created_by === user?.id || myRole === 'owner' || myRole === 'admin')

  function onDelete() {
    if (!window.confirm('Delete this expense? It remains in history.')) return
    deleteMutation.mutate()
  }

  return (
    <div className="page page-narrow">
      <header className="page-header">
        <div>
          <p className="eyebrow">Expense</p>
          <h1>{expense.description}</h1>
          <p className="muted">
            {formatDate(expense.expense_date)}
            {expense.group_id ? (
              <>
                {' · '}
                <Link to={`/app/groups/${expense.group_id}`}>Back to group</Link>
              </>
            ) : null}
          </p>
        </div>
        <div className="form-actions">
          {canEdit ? (
            <>
              <Link className="btn btn-ghost" to={`/app/expenses/${expense.id}/edit`}>
                Edit
              </Link>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={onDelete}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </>
          ) : null}
        </div>
      </header>

      {expense.deleted_at ? <Alert>This expense was deleted. History remains.</Alert> : null}
      {deleteMutation.isError ? <Alert>{deleteMutation.error.message}</Alert> : null}

      <section className="card">
        <div className="detail-summary">
          <div>
            <p className="muted small">Amount</p>
            <h2>{formatInr(expense.amount_minor)}</h2>
          </div>
          <div>
            <p className="muted small">Category</p>
            <p>{category?.name ?? 'Other'}</p>
          </div>
          <div>
            <p className="muted small">Split</p>
            <p>{expense.split_method}</p>
          </div>
          <div>
            <p className="muted small">Version</p>
            <p>{expense.version}</p>
          </div>
        </div>
        {expense.notes ? <p className="muted">{expense.notes}</p> : null}
      </section>

      <section className="card">
        <h2>Paid by</h2>
        <ul className="list">
          {payers.map((payer) => {
            const profile = profiles.get(payer.user_id)
            return (
              <li key={payer.id} className="list-row">
                <Avatar
                  name={profile?.display_name ?? 'Member'}
                  url={profile?.avatar_url}
                  size={30}
                />
                <span className="list-row-main">
                  {profile?.display_name ?? 'Member'}
                </span>
                <span>{formatInr(payer.amount_minor)}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2>Owed by</h2>
        <ul className="list">
          {participants.map((participant) => {
            const profile = profiles.get(participant.user_id)
            return (
              <li key={participant.id} className="list-row">
                <Avatar
                  name={profile?.display_name ?? 'Member'}
                  url={profile?.avatar_url}
                  size={30}
                />
                <span className="list-row-main">
                  {profile?.display_name ?? 'Member'}
                  {participant.percent_bp != null ? (
                    <span className="muted small">
                      {(participant.percent_bp / 100).toFixed(2)}%
                    </span>
                  ) : null}
                  {participant.share_units != null ? (
                    <span className="muted small">{participant.share_units} shares</span>
                  ) : null}
                </span>
                <span>{formatInr(participant.owed_minor)}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2>History</h2>
        {history.data && history.data.length > 0 ? (
          <ul className="list">
            {history.data.map((entry, index) => (
              <li key={`${entry.action}-${entry.changed_at}-${index}`} className="list-row">
                <span className="list-row-main">{entry.action}</span>
                <span className="muted small">{formatDate(entry.changed_at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No history recorded yet.</p>
        )}
      </section>

      {expense.group_id ? (
        <Link className="btn btn-ghost" to={`/app/groups/${expense.group_id}/expenses`}>
          All group expenses
        </Link>
      ) : null}
    </div>
  )
}
