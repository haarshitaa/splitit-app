import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { getGroupDetail } from '../lib/data'
import {
  listExpenseCategories,
  listGroupExpenses,
  type ExpenseFilters,
  type ExpenseSort,
} from '../lib/expenses'
import { formatDate, formatInr } from '../lib/format'

const SORTS: { value: ExpenseSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'amount_high', label: 'Amount: high to low' },
  { value: 'amount_low', label: 'Amount: low to high' },
]

function rupeesToMinor(value: string): number | undefined {
  if (!value.trim()) return undefined
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount < 0) return undefined
  return Math.round(amount * 100)
}

function readFilters(params: URLSearchParams): ExpenseFilters {
  const sort = params.get('sort')
  return {
    q: params.get('q') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    categoryId: params.get('category') ?? '',
    personId: params.get('person') ?? '',
    minMinor: rupeesToMinor(params.get('min') ?? ''),
    maxMinor: rupeesToMinor(params.get('max') ?? ''),
    sort: SORTS.some((option) => option.value === sort) ? (sort as ExpenseSort) : 'newest',
  }
}

export function GroupExpensesPage() {
  const { groupId } = useParams<{ groupId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => readFilters(searchParams), [searchParams])
  const [qInput, setQInput] = useState(filters.q ?? '')

  useEffect(() => {
    const timer = setTimeout(() => {
      const current = searchParams.get('q') ?? ''
      if (qInput.trim() === current) return
      const next = new URLSearchParams(searchParams)
      if (qInput.trim()) next.set('q', qInput.trim())
      else next.delete('q')
      setSearchParams(next, { replace: true })
    }, 300)
    return () => clearTimeout(timer)
  }, [qInput, searchParams, setSearchParams])

  const group = useQuery({
    queryKey: ['group', groupId],
    queryFn: () => getGroupDetail(groupId!),
    enabled: Boolean(groupId),
  })

  const categories = useQuery({
    queryKey: ['expense-categories'],
    queryFn: listExpenseCategories,
  })

  const expenses = useQuery({
    queryKey: ['expenses', groupId, filters],
    queryFn: () => listGroupExpenses(groupId!, filters),
    enabled: Boolean(groupId),
  })

  const categoryNames = new Map((categories.data ?? []).map((category) => [category.id, category.name]))
  const memberNames = new Map(
    (group.data?.members ?? []).map((member) => [
      member.user_id,
      group.data?.profiles.get(member.user_id)?.display_name ?? 'Member',
    ]),
  )
  const hasFilters = Boolean(
    filters.q ||
      filters.from ||
      filters.to ||
      filters.categoryId ||
      filters.personId ||
      filters.minMinor !== undefined ||
      filters.maxMinor !== undefined ||
      (filters.sort && filters.sort !== 'newest'),
  )

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  function clearFilters() {
    setQInput('')
    setSearchParams({}, { replace: true })
  }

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

      <section className="card">
        <div className="filter-grid">
          <div className="field filter-search">
            <label htmlFor="expenseSearch">Search</label>
            <input
              id="expenseSearch"
              className="input"
              type="search"
              placeholder="Search description"
              value={qInput}
              onChange={(event) => setQInput(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="expenseCategory">Category</label>
            <select
              id="expenseCategory"
              className="input"
              value={filters.categoryId}
              onChange={(event) => updateFilter('category', event.target.value)}
            >
              <option value="">All categories</option>
              {(categories.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="expensePerson">Person</label>
            <select
              id="expensePerson"
              className="input"
              value={filters.personId}
              onChange={(event) => updateFilter('person', event.target.value)}
            >
              <option value="">Anyone</option>
              {[...memberNames.entries()].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="expenseFrom">From</label>
            <input
              id="expenseFrom"
              className="input"
              type="date"
              value={filters.from}
              onChange={(event) => updateFilter('from', event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="expenseTo">To</label>
            <input
              id="expenseTo"
              className="input"
              type="date"
              value={filters.to}
              onChange={(event) => updateFilter('to', event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="expenseMin">Min amount (INR)</label>
            <input
              id="expenseMin"
              className="input"
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              value={searchParams.get('min') ?? ''}
              onChange={(event) => updateFilter('min', event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="expenseMax">Max amount (INR)</label>
            <input
              id="expenseMax"
              className="input"
              type="number"
              min="0"
              step="0.01"
              placeholder="No limit"
              value={searchParams.get('max') ?? ''}
              onChange={(event) => updateFilter('max', event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="expenseSort">Sort</label>
            <select
              id="expenseSort"
              className="input"
              value={filters.sort}
              onChange={(event) => updateFilter('sort', event.target.value)}
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="filter-footer">
          <span className="muted small">
            {expenses.isFetching
              ? 'Updating...'
              : `${expenses.data?.length ?? 0} matching expense${(expenses.data?.length ?? 0) === 1 ? '' : 's'}`}
          </span>
          {hasFilters ? (
            <button className="btn btn-ghost small" type="button" onClick={clearFilters}>
              Clear filters
            </button>
          ) : null}
        </div>
      </section>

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
                      {formatDate(expense.expense_date)} · {categoryNames.get(expense.category_id) ?? 'Other'} · Paid by{' '}
                      {payerNames || 'someone'}
                    </span>
                  </div>
                  <span>{formatInr(expense.amount_minor)}</span>
                </li>
              )
            })}
          </ul>
        </section>
      ) : hasFilters ? (
        <EmptyState
          title="No matching expenses"
          description="Try a different search or clear the filters to see every expense."
          action={
            <button className="btn btn-primary" type="button" onClick={clearFilters}>
              Clear filters
            </button>
          }
        />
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
