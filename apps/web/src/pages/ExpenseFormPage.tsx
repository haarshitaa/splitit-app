import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { computeSplit, SplitValidationError, type SplitMethod } from '@splitit/shared'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { Avatar } from '../components/Avatar'
import { TextField } from '../components/TextField'
import { FriendExpenseForm } from '../components/FriendExpenseForm'
import { getGroupDetail, type GroupDetail } from '../lib/data'
import {
  createExpense,
  getExpenseDetail,
  listExpenseCategories,
  updateExpense,
  type CategoryRow,
  type ExpenseDetail,
  type ExpensePayload,
} from '../lib/expenses'
import {
  formatInr,
  parsePercentToBp,
  parseRupeesToPaise,
  paiseToInput,
  percentBpToInput,
} from '../lib/format'

type Method = SplitMethod

function todayInput(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
}

export function ExpenseFormPage() {
  const { groupId, expenseId } = useParams<{ groupId?: string; expenseId?: string }>()
  const { user, profile } = useAuth()
  const isEdit = Boolean(expenseId)

  const expense = useQuery({
    queryKey: ['expense', expenseId],
    queryFn: () => getExpenseDetail(expenseId!),
    enabled: isEdit,
  })

  const effectiveGroupId = groupId ?? expense.data?.expense.group_id ?? null

  const group = useQuery({
    queryKey: ['group', effectiveGroupId],
    queryFn: () => getGroupDetail(effectiveGroupId!),
    enabled: Boolean(effectiveGroupId),
  })

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: listExpenseCategories,
  })

  if (isEdit && expense.isLoading) {
    return <div className="page"><p className="muted">Loading expense...</p></div>
  }
  if (isEdit && (expense.isError || !expense.data)) {
    return (
      <div className="page page-narrow">
        <Alert>This expense does not exist or you cannot see it.</Alert>
      </div>
    )
  }
  const detail = expense.data

  if (isEdit && detail && !detail.expense.group_id) {
    if (categories.isLoading) {
      return <div className="page"><p className="muted">Loading form...</p></div>
    }
    if (!categories.data) {
      return (
        <div className="page page-narrow">
          <Alert>Categories could not be loaded.</Alert>
        </div>
      )
    }
    if (!user) return null

    const ids = new Set([
      ...detail.payers.map((payer) => payer.user_id),
      ...detail.participants.map((participant) => participant.user_id),
      detail.expense.created_by,
    ])
    const people = [...ids].map((id) => {
      const person = detail.profiles.get(id)
      return {
        id,
        display_name:
          person?.display_name ??
          (id === user.id ? profile?.display_name ?? 'You' : 'Friend'),
        avatar_url: person?.avatar_url,
      }
    })

    return (
      <FriendExpenseForm
        mode="edit"
        meId={user.id}
        people={people}
        categories={categories.data}
        detail={detail}
      />
    )
  }

  if (group.isLoading || categories.isLoading) {
    return <div className="page"><p className="muted">Loading form...</p></div>
  }
  if (!group.data || group.isError) {
    return (
      <div className="page page-narrow">
        <Alert>Group not found.</Alert>
      </div>
    )
  }
  if (!categories.data) {
    return (
      <div className="page page-narrow">
        <Alert>Categories could not be loaded.</Alert>
      </div>
    )
  }
  if (!user) return null

  return (
    <ExpenseForm
      key={expenseId ?? 'new'}
      mode={isEdit ? 'edit' : 'create'}
      group={group.data}
      categories={categories.data}
      detail={detail}
      meId={user.id}
    />
  )
}

function ExpenseForm({
  mode,
  group,
  categories,
  detail,
  meId,
}: {
  mode: 'create' | 'edit'
  group: GroupDetail
  categories: CategoryRow[]
  detail?: ExpenseDetail
  meId: string
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const clientRequestId = useRef(crypto.randomUUID())

  const members = group.members
  const profiles = group.profiles
  const defaultCategory =
    categories.find((category) => category.key === 'food')?.id ?? categories[0]?.id ?? ''

  const initialParticipants =
    detail?.participants.map((participant) => participant.user_id) ??
    members.map((member) => member.user_id)

  const initialPayers =
    detail?.payers.map((payer) => ({ userId: payer.user_id, amountMinor: payer.amount_minor })) ??
    [{ userId: meId, amountMinor: 0 }]

  const [description, setDescription] = useState(detail?.expense.description ?? '')
  const [notes, setNotes] = useState(detail?.expense.notes ?? '')
  const [amount, setAmount] = useState(
    detail ? paiseToInput(detail.expense.amount_minor) : '',
  )
  const [categoryId, setCategoryId] = useState(detail?.expense.category_id ?? defaultCategory)
  const [date, setDate] = useState(detail?.expense.expense_date ?? todayInput())
  const [method, setMethod] = useState<Method>(detail?.expense.split_method ?? 'equal')

  const [payerIds, setPayerIds] = useState<string[]>(initialPayers.map((payer) => payer.userId))
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>(
    Object.fromEntries(initialPayers.map((payer) => [payer.userId, paiseToInput(payer.amountMinor)])),
  )

  const [participantIds, setParticipantIds] = useState<string[]>(initialParticipants)
  const [exactInputs, setExactInputs] = useState<Record<string, string>>(
    Object.fromEntries(
      (detail?.participants ?? []).map((participant) => [
        participant.user_id,
        paiseToInput(participant.owed_minor),
      ]),
    ),
  )
  const [percentInputs, setPercentInputs] = useState<Record<string, string>>(
    Object.fromEntries(
      (detail?.participants ?? []).map((participant) => [
        participant.user_id,
        participant.percent_bp == null ? '' : percentBpToInput(participant.percent_bp),
      ]),
    ),
  )
  const [shareInputs, setShareInputs] = useState<Record<string, string>>(
    Object.fromEntries(
      (detail?.participants ?? []).map((participant) => [
        participant.user_id,
        participant.share_units == null ? '' : String(participant.share_units),
      ]),
    ),
  )

  const [error, setError] = useState<string | null>(null)

  const amountMinor = parseRupeesToPaise(amount)

  const selectedMembers = members.filter((member) => participantIds.includes(member.user_id))

  const payerTotal = payerIds.reduce((sum, id) => {
    if (payerIds.length === 1 && amountMinor != null) return amountMinor
    const parsed = parseRupeesToPaise(payerAmounts[id] ?? '')
    return sum + (parsed ?? -1)
  }, 0)

  const preview = useMemo(() => {
    if (amountMinor == null || amountMinor <= 0) {
      return { allocations: null, error: 'Enter a valid amount.' }
    }
    if (selectedMembers.length === 0) {
      return { allocations: null, error: 'Select at least one participant.' }
    }
    try {
      const participants = selectedMembers.map((member) => {
        const userId = member.user_id
        if (method === 'exact') {
          const owed = parseRupeesToPaise(exactInputs[userId] ?? '')
          if (owed == null) throw new SplitValidationError('Every participant needs an exact amount.')
          return { userId, owedMinor: owed }
        }
        if (method === 'percent') {
          const bp = parsePercentToBp(percentInputs[userId] ?? '')
          if (bp == null) throw new SplitValidationError('Every participant needs a percentage.')
          return { userId, percentBp: bp }
        }
        if (method === 'shares') {
          const units = Number(shareInputs[userId] ?? '')
          if (!Number.isFinite(units) || units <= 0) {
            throw new SplitValidationError('Every participant needs a positive share.')
          }
          return { userId, shareUnits: units }
        }
        return { userId }
      })

      return {
        allocations: computeSplit({ amountMinor, method, participants }),
        error: null,
      }
    } catch (caught) {
      return {
        allocations: null,
        error: caught instanceof Error ? caught.message : 'Check the split values.',
      }
    }
  }, [
    amountMinor,
    method,
    selectedMembers,
    exactInputs,
    percentInputs,
    shareInputs,
  ])

  const payerSumValid = amountMinor != null && amountMinor > 0 && payerTotal === amountMinor
  const splitValid = !preview.error && preview.allocations != null
  const canSubmit = payoutValid(payerIds) && payerSumValid && splitValid

  function payoutValid(ids: string[]) {
    if (ids.length === 0) return false
    if (ids.length === 1) return amountMinor != null && amountMinor > 0
    return ids.every((id) => {
      const parsed = parseRupeesToPaise(payerAmounts[id] ?? '')
      return parsed != null && parsed >= 0
    })
  }

  function changeAmount(next: string) {
    setAmount(next)
    const parsed = parseRupeesToPaise(next)
    if (payerIds.length === 1 && parsed != null) {
      setPayerAmounts({ [payerIds[0]]: paiseToInput(parsed) })
    }
  }

  function togglePayer(userId: string) {
    setPayerIds((current) => {
      const next = current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId]
      if (next.length === 1 && amountMinor != null) {
        setPayerAmounts((amounts) => ({ ...amounts, [next[0]]: paiseToInput(amountMinor) }))
      }
      return next
    })
  }

  function toggleParticipant(userId: string) {
    setParticipantIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    )
  }

  function changeMethod(next: Method) {
    setMethod(next)
    const ids = [...participantIds].sort()
    if (next === 'shares') {
      setShareInputs(Object.fromEntries(ids.map((id) => [id, '1'])))
    }
    if (next === 'percent') {
      const base = Math.floor(10_000 / Math.max(ids.length, 1))
      let remainder = 10_000 - base * ids.length
      const values: Record<string, string> = {}
      for (const id of ids) {
        const bp = base + (remainder > 0 ? 1 : 0)
        if (remainder > 0) remainder -= 1
        values[id] = percentBpToInput(bp)
      }
      setPercentInputs(values)
    }
    if (next === 'exact') {
      if (amountMinor != null && amountMinor > 0 && ids.length > 0) {
        try {
          const allocations = computeSplit({
            amountMinor,
            method: 'equal',
            participants: ids.map((userId) => ({ userId })),
          })
          setExactInputs(
            Object.fromEntries(allocations.map((row) => [row.userId, paiseToInput(row.owedMinor)])),
          )
        } catch {
          setExactInputs({})
        }
      }
    }
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (amountMinor == null || amountMinor <= 0) throw new Error('Enter a valid amount.')
      if (!categoryId) throw new Error('Choose a category.')
      if (!preview.allocations) throw new Error(preview.error ?? 'Check the split.')
      if (!payerSumValid) throw new Error('Payer amounts must add up to the total.')
      const payers = payerIds.map((userId) => ({
        user_id: userId,
        amount_minor:
          payerIds.length === 1
            ? amountMinor
            : (parseRupeesToPaise(payerAmounts[userId] ?? '') as number),
      }))
      const payload: ExpensePayload = {
        group_id: group.group.id,
        description: description.trim(),
        notes: notes.trim() || undefined,
        category_id: categoryId,
        amount_minor: amountMinor,
        currency: 'INR',
        split_method: method,
        expense_date: date,
        payers,
        participants: preview.allocations.map((allocation) => {
          const input = selectedMembers.find((member) => member.user_id === allocation.userId)
          if (!input) throw new Error('Participant mismatch.')
          const participant: ExpensePayload['participants'][number] = {
            user_id: allocation.userId,
            owed_minor: allocation.owedMinor,
          }
          if (method === 'percent') {
            participant.percent_bp = parsePercentToBp(
              percentInputs[allocation.userId] ?? '',
            ) as number
          }
          if (method === 'shares') {
            participant.share_units = Number(shareInputs[allocation.userId] ?? '')
          }
          return participant
        }),
      }

      if (mode === 'edit' && detail) {
        await updateExpense(detail.expense.id, payload, detail.expense.version)
        return detail.expense.id
      }
      return createExpense(payload, clientRequestId.current)
    },
    onSuccess: async (expenseId) => {
      await queryClient.invalidateQueries({ queryKey: ['expenses', group.group.id] })
      await queryClient.invalidateQueries({ queryKey: ['group', group.group.id] })
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
      await queryClient.invalidateQueries({ queryKey: ['expense', expenseId] })
      await queryClient.invalidateQueries({ queryKey: ['expense-history', expenseId] })
      navigate(`/app/expenses/${expenseId}`, { replace: true })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    mutation.mutate()
  }

  const previewByUser = new Map(
    (preview.allocations ?? []).map((row) => [row.userId, row.owedMinor]),
  )

  const percentTotal = selectedMembers.reduce(
    (sum, member) => sum + (parsePercentToBp(percentInputs[member.user_id] ?? '') ?? 0),
    0,
  )
  const shareTotal = selectedMembers.reduce(
    (sum, member) => sum + (Number(shareInputs[member.user_id] ?? '') || 0),
    0,
  )

  return (
    <div className="page page-narrow">
      <header className="page-header">
        <div>
          <p className="eyebrow">{mode === 'edit' ? 'Edit expense' : 'New expense'}</p>
          <h1>{mode === 'edit' ? 'Update expense' : 'Add an expense'}</h1>
          <p className="muted">{group.group.name}</p>
        </div>
      </header>

      <form className="stack" onSubmit={onSubmit}>
        {error ? <Alert>{error}</Alert> : null}

        <section className="card stack">
          <TextField
            id="description"
            label="Description"
            required
            maxLength={200}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Dinner, rent, cab..."
          />
          <div className="form-grid">
            <div className="field">
              <label htmlFor="amount">Amount (INR)</label>
              <input
                id="amount"
                className="input"
                inputMode="decimal"
                required
                value={amount}
                onChange={(event) => changeAmount(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="field">
              <label htmlFor="date">Date</label>
              <input
                id="date"
                className="input"
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="category">Category</label>
            <select
              id="category"
              className="input"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <TextField
            id="notes"
            label="Notes (optional)"
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </section>

        <section className="card">
          <h2>Paid by</h2>
          <p className="muted small">Select who paid and how much.</p>
          <div className="stack-tight">
            {members.map((member) => {
              const profile = profiles.get(member.user_id)
              const name = profile?.display_name ?? 'Member'
              const checked = payerIds.includes(member.user_id)
              return (
                <div key={member.user_id} className="payer-row">
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePayer(member.user_id)}
                    />
                    <Avatar name={name} url={profile?.avatar_url} size={28} />
                    <span>{name}</span>
                  </label>
                  {checked && payerIds.length > 1 ? (
                    <input
                      className="input input-small"
                      inputMode="decimal"
                      value={payerAmounts[member.user_id] ?? ''}
                      onChange={(event) =>
                        setPayerAmounts((current) => ({
                          ...current,
                          [member.user_id]: event.target.value,
                        }))
                      }
                      placeholder="0.00"
                      aria-label={`Amount paid by ${name}`}
                    />
                  ) : null}
                </div>
              )
            })}
          </div>
          {!payerSumValid ? (
            <p className="muted small">
              Payer total: {formatInr(payerTotal < 0 ? 0 : payerTotal)} · must equal{' '}
              {amountMinor != null ? formatInr(amountMinor) : 'the total'}.
            </p>
          ) : null}
        </section>

        <section className="card">
          <h2>Split between</h2>
          <div className="stack-tight">
            {members.map((member) => {
              const profile = profiles.get(member.user_id)
              const name = profile?.display_name ?? 'Member'
              const checked = participantIds.includes(member.user_id)
              return (
                <div key={member.user_id} className="split-row">
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleParticipant(member.user_id)}
                    />
                    <Avatar name={name} url={profile?.avatar_url} size={28} />
                    <span>{name}</span>
                  </label>
                  {checked && method === 'exact' ? (
                    <input
                      className="input input-small"
                      inputMode="decimal"
                      value={exactInputs[member.user_id] ?? ''}
                      onChange={(event) =>
                        setExactInputs((current) => ({
                          ...current,
                          [member.user_id]: event.target.value,
                        }))
                      }
                      aria-label={`Exact amount for ${name}`}
                    />
                  ) : null}
                  {checked && method === 'percent' ? (
                    <div className="input-suffix">
                      <input
                        className="input input-small"
                        inputMode="decimal"
                        value={percentInputs[member.user_id] ?? ''}
                        onChange={(event) =>
                          setPercentInputs((current) => ({
                            ...current,
                            [member.user_id]: event.target.value,
                          }))
                        }
                        aria-label={`Percentage for ${name}`}
                      />
                      <span>%</span>
                    </div>
                  ) : null}
                  {checked && method === 'shares' ? (
                    <input
                      className="input input-small"
                      inputMode="decimal"
                      value={shareInputs[member.user_id] ?? ''}
                      onChange={(event) =>
                        setShareInputs((current) => ({
                          ...current,
                          [member.user_id]: event.target.value,
                        }))
                      }
                      aria-label={`Shares for ${name}`}
                    />
                  ) : null}
                  {checked && previewByUser.has(member.user_id) ? (
                    <span className="muted small split-owed">
                      {formatInr(previewByUser.get(member.user_id) ?? 0)}
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>

          <div className="field split-method">
            <label htmlFor="method">Split method</label>
            <select
              id="method"
              className="input"
              value={method}
              onChange={(event) => changeMethod(event.target.value as Method)}
            >
              <option value="equal">Equally</option>
              <option value="exact">Exact amounts</option>
              <option value="percent">Percentage</option>
              <option value="shares">Shares</option>
            </select>
          </div>

          {method === 'percent' ? (
            <p className={percentTotal === 10000 ? 'muted small' : 'small negative'}>
              Percentages total {(percentTotal / 100).toFixed(2)}% (must be 100%).
            </p>
          ) : null}
          {method === 'shares' ? (
            <p className="muted small">Total shares: {shareTotal.toFixed(2)}</p>
          ) : null}
          {preview.error ? <Alert>{preview.error}</Alert> : null}
        </section>

        <section className="card">
          <h2>Preview</h2>
          {preview.allocations ? (
            <ul className="list">
              {preview.allocations.map((allocation) => {
                const profile = profiles.get(allocation.userId)
                return (
                  <li key={allocation.userId} className="list-row">
                    <span className="list-row-main">
                      {profile?.display_name ?? 'Member'}
                    </span>
                    <span>{formatInr(allocation.owedMinor)}</span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="muted">Fix the split to see the preview.</p>
          )}
        </section>

        <div className="form-actions">
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => navigate(`/app/groups/${group.group.id}`)}
          >
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" disabled={!canSubmit || mutation.isPending}>
            {mutation.isPending
              ? 'Saving...'
              : mode === 'edit'
                ? 'Save changes'
                : 'Add expense'}
          </button>
        </div>
      </form>
    </div>
  )
}
