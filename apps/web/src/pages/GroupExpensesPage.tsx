import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { getGroupDetail } from '../lib/data'
import { listGroupExpenses } from '../lib/expenses'
import { formatDate, formatInr } from '../lib/format'

export function GroupExpensesPage() {
  const { groupId } = useParams<{ groupId: string }>()

  const group = useQuery({
    queryKey: ['group', groupId],
    queryFn: () => getGroupDetail(groupId!),
    enabled: Boolean(groupId),
  })

  const expenses = useQuery({
    queryKey: ['expenses', groupId],
    queryFn: () => listGroupExpenses(groupId!),
    enabled: Boolean(groupId),
  })

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Expenses</p>
          <h1>{group.data?.group.name ?? 'Group expenses'}</h1>
          <p className="muted">Every entry is an immutable ledger input.</p>
        </div>
        <Link className="btn btn-primary" to={`/app/groups/${groupId}/expenses/new`}>
          Add expense
        </Link>
      </header>

      {expenses.isLoading ? (
        <p className="muted">Loading expenses...</p>
      ) : expenses.isError ? (
        <p className="alert alert-error">Could not load expenses.</p>
      ) : expenses.data && expenses.data.length > 0 ? (
        <section className="card">
          <ul className="list">
            {expenses.data.map(({ expense, payers, profiles }) => {
              const payerNames = payers
                .map((payer) => profiles.get(payer.user_id)?.display_name ?? 'Someone')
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
        </section>
      ) : (
        <EmptyState
          title="No expenses yet"
          description="Add the first expense to start building balances."
          action={
            <Link className="btn btn-primary" to={`/app/groups/${groupId}/expenses/new`}>
              Add expense
            </Link>
          }
        />
      )}

      <div>
        <Link className="btn btn-ghost" to={`/app/groups/${groupId}`}>
          Back to group
        </Link>
      </div>
    </div>
  )
}
