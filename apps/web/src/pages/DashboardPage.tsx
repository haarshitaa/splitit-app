import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { EmptyState } from '../components/EmptyState'
import { GroupCard } from '../components/GroupCard'
import { listGroups } from '../lib/data'
import { getDashboardSummary, monthRange } from '../lib/reports'
import { formatInr } from '../lib/format'

export function DashboardPage() {
  const { profile } = useAuth()
  const groups = useQuery({ queryKey: ['groups'], queryFn: listGroups })
  const range = monthRange()
  const summary = useQuery({
    queryKey: ['dashboard-summary', range.from, range.to],
    queryFn: () => getDashboardSummary(range.from, range.to),
  })

  const firstName = profile?.display_name?.split(/\s+/)[0] ?? 'there'

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h1>Hi, {firstName}</h1>
          <p className="muted">Here is where your shared money stands.</p>
        </div>
        <Link className="btn btn-primary" to="/app/groups/new">
          New group
        </Link>
      </header>

      <section className="summary-grid">
        <div className="summary-card">
          <span className="muted small">Overall net</span>
          <strong className={(summary.data?.net_minor ?? 0) >= 0 ? "positive" : "negative"}>
            {summary.data ? formatInr(summary.data.net_minor) : "—"}
          </strong>
          <span className="muted small">across groups and friends</span>
        </div>
        <div className="summary-card">
          <span className="muted small">Owed to you (groups)</span>
          <strong className="positive">
            {summary.data ? formatInr(summary.data.owed_minor) : "—"}
          </strong>
          <span className="muted small">active groups: {summary.data?.group_count ?? "—"}</span>
        </div>
        <div className="summary-card">
          <span className="muted small">You owe (groups)</span>
          <strong className="negative">
            {summary.data ? formatInr(summary.data.owe_minor) : "—"}
          </strong>
          <span className="muted small">settle from a group page</span>
        </div>
        <div className="summary-card">
          <span className="muted small">Spent this month</span>
          <strong>{summary.data ? formatInr(summary.data.month_spend_minor) : "—"}</strong>
          <span className="muted small">your share</span>
        </div>
      </section>

      <section className="quick-actions">
        <Link to="/app/groups" className="quick-action">
          <strong>Groups</strong>
          <span className="muted small">Trips, homes and shared plans</span>
        </Link>
        <Link to="/app/friends" className="quick-action">
          <strong>Friends</strong>
          <span className="muted small">Requests and people you split with</span>
        </Link>
        <Link to="/app/settings/payments" className="quick-action">
          <strong>Payment details</strong>
          <span className="muted small">Save an optional UPI ID for settlements</span>
        </Link>
      </section>

      <section>
        <div className="section-heading">
          <h2>Your groups</h2>
          {groups.data && groups.data.length > 0 ? (
            <Link to="/app/groups" className="small">
              View all
            </Link>
          ) : null}
        </div>

        {groups.isLoading ? (
          <p className="muted">Loading groups...</p>
        ) : groups.isError ? (
          <p className="alert alert-error">Could not load groups.</p>
        ) : groups.data && groups.data.length > 0 ? (
          <div className="group-grid">
            {groups.data.slice(0, 6).map((group) => (
              <GroupCard key={group.group_id} group={group} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No groups yet"
            description="Create a group for a trip, your home, or a one-off event."
            action={
              <Link className="btn btn-primary" to="/app/groups/new">
                Create your first group
              </Link>
            }
          />
        )}
      </section>
    </div>
  )
}
