import { Link } from 'react-router-dom'
import type { GroupSummary } from '../lib/data'
import { categoryLabel, formatInr } from '../lib/format'

export function GroupCard({ group }: { group: GroupSummary }) {
  const net = group.my_net_minor

  return (
    <Link to={`/app/groups/${group.group_id}`} className="group-card">
      <div>
        <span className="badge">{categoryLabel(group.category)}</span>
        <h3>{group.name}</h3>
        <p className="muted small">
          {group.member_count} {group.member_count === 1 ? 'member' : 'members'}
        </p>
      </div>
      <div className={net === 0 ? 'muted' : net > 0 ? 'positive' : 'negative'}>
        <span className="group-card-amount">
          {net === 0 ? 'Settled' : formatInr(net)}
        </span>
        <span className="group-card-caption">
          {net === 0 ? 'all square' : net > 0 ? 'you are owed' : 'you owe'}
        </span>
      </div>
    </Link>
  )
}
