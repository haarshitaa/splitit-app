import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { GroupCard } from '../components/GroupCard'
import { listGroups } from '../lib/data'

export function GroupsPage() {
  const groups = useQuery({ queryKey: ['groups'], queryFn: listGroups })

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Groups</p>
          <h1>Shared spaces</h1>
          <p className="muted">Every group has its own members and balances.</p>
        </div>
        <Link className="btn btn-primary" to="/app/groups/new">
          New group
        </Link>
      </header>

      {groups.isLoading ? (
        <p className="muted">Loading groups...</p>
      ) : groups.isError ? (
        <p className="alert alert-error">Could not load groups.</p>
      ) : groups.data && groups.data.length > 0 ? (
        <div className="group-grid">
          {groups.data.map((group) => (
            <GroupCard key={group.group_id} group={group} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No groups yet"
          description="Start with a trip or a shared home, then add your friends."
          action={
            <Link className="btn btn-primary" to="/app/groups/new">
              Create a group
            </Link>
          }
        />
      )}
    </div>
  )
}
