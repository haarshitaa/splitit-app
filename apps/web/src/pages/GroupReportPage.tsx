import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getGroupCategoryReport,
  getGroupMemberReport,
  getGroupName,
  monthRange,
} from '../lib/reports'
import { formatInr } from '../lib/format'

export function GroupReportPage() {
  const { groupId } = useParams<{ groupId: string }>()
  const defaultRange = monthRange()
  const [from, setFrom] = useState(defaultRange.from)
  const [to, setTo] = useState(defaultRange.to)

  const groupName = useQuery({
    queryKey: ['group-name', groupId],
    queryFn: () => getGroupName(groupId!),
    enabled: Boolean(groupId),
  })

  const categories = useQuery({
    queryKey: ['group-category-report', groupId, from, to],
    queryFn: () => getGroupCategoryReport(groupId!, from, to),
    enabled: Boolean(groupId),
  })

  const members = useQuery({
    queryKey: ['group-member-report', groupId, from, to],
    queryFn: () => getGroupMemberReport(groupId!, from, to),
    enabled: Boolean(groupId),
  })

  const total = (categories.data ?? []).reduce((sum, row) => sum + row.total_minor, 0)
  const max = Math.max(1, ...(categories.data ?? []).map((row) => row.total_minor))

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Report</p>
          <h1>{groupName.data ?? 'Group report'}</h1>
          <p className="muted">Spending by category and by member for a date range.</p>
        </div>
        <Link className="btn btn-ghost" to={`/app/groups/${groupId}`}>
          Back to group
        </Link>
      </header>

      <section className="card">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="reportFrom">From</label>
            <input
              id="reportFrom"
              className="input"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="reportTo">To</label>
            <input
              id="reportTo"
              className="input"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
        </div>
        <p className="muted small">Total group spend in range: {formatInr(total)}</p>
      </section>

      <section className="card">
        <h2>Spend by category</h2>
        {categories.isLoading ? (
          <p className="muted">Loading report...</p>
        ) : categories.data && categories.data.length > 0 ? (
          <ul className="report-bars">
            {categories.data.map((row) => (
              <li key={row.category_name} className="report-bar-row">
                <div className="report-bar-label">
                  <strong>{row.category_name}</strong>
                  <span className="muted small">
                    {formatInr(row.total_minor)} total · {formatInr(row.my_share_minor)} your share
                  </span>
                </div>
                <div className="report-bar">
                  <div
                    className="report-bar-fill"
                    style={{ width: `${Math.max(2, (row.total_minor / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No expenses in this range.</p>
        )}
      </section>

      <section className="card">
        <h2>Members</h2>
        {members.isLoading ? (
          <p className="muted">Loading members...</p>
        ) : members.data && members.data.length > 0 ? (
          <ul className="list">
            {members.data.map((member) => (
              <li key={member.user_id} className="list-row">
                <span className="list-row-main">{member.display_name}</span>
                <span className="muted small">paid {formatInr(member.paid_minor)}</span>
                <span className="muted small">share {formatInr(member.share_minor)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No member activity in this range.</p>
        )}
      </section>
    </div>
  )
}
