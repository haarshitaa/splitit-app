import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { simplifyDebts } from '@splitit/shared'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { Avatar } from '../components/Avatar'
import { MemberPicker } from '../components/MemberPicker'
import { SettleUpDialog } from '../components/SettleUpDialog'
import { SettlementList } from '../components/SettlementList'
import {
  addGroupMembers,
  createGroupInvite,
  getGroupDetail,
  leaveGroup,
  loadFriendsData,
  removeGroupMember,
} from '../lib/data'
import { categoryLabel, formatDate, formatInr } from '../lib/format'

export function GroupDetailPage() {
  const { groupId } = useParams<{ groupId: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const detail = useQuery({
    queryKey: ['group', groupId],
    queryFn: () => getGroupDetail(groupId!),
    enabled: Boolean(groupId),
  })

  const friends = useQuery({
    queryKey: ['friends', user?.id],
    queryFn: () => loadFriendsData(user!.id),
    enabled: Boolean(user),
  })

  const [selectedAdd, setSelectedAdd] = useState<string[]>([])
  const [settleOpen, setSettleOpen] = useState(false)
  const [invite, setInvite] = useState<{ token: string; expires_at: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const me = detail.data?.members.find((member) => member.user_id === user?.id)
  const isAdmin = me?.role === 'owner' || me?.role === 'admin'
  const isOwner = me?.role === 'owner'

  const addMutation = useMutation({
    mutationFn: (ids: string[]) => addGroupMembers(groupId!, ids),
    onSuccess: async (count) => {
      setSelectedAdd([])
      setNotice(`${count} member${count === 1 ? '' : 's'} added.`)
      await queryClient.invalidateQueries({ queryKey: ['group', groupId] })
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const inviteMutation = useMutation({
    mutationFn: () => createGroupInvite(groupId!),
    onSuccess: (result) => {
      setInvite(result)
      setNotice('Invite link created. It expires in 7 days.')
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const removeMutation = useMutation({
    mutationFn: (userId: string) => removeGroupMember(groupId!, userId),
    onSuccess: async () => {
      setNotice('Member removed.')
      await queryClient.invalidateQueries({ queryKey: ['group', groupId] })
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const leaveMutation = useMutation({
    mutationFn: () => leaveGroup(groupId!),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      await queryClient.invalidateQueries({ queryKey: ['friend-balances'] })
      navigate('/app/groups', { replace: true })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  if (detail.isLoading) {
    return (
      <div className="page">
        <p className="muted">Loading group...</p>
      </div>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="page page-narrow">
        <Alert>This group does not exist or you are not a member.</Alert>
        <button className="btn btn-ghost" type="button" onClick={() => navigate('/app/groups')}>
          Back to groups
        </button>
      </div>
    )
  }

  const { group, members, profiles, balances } = detail.data
  const balanceByUser = new Map(balances.map((balance) => [balance.user_id, balance.net_minor]))
  const memberIds = new Set(members.map((member) => member.user_id))

  let suggestions: ReturnType<typeof simplifyDebts> = []
  if (group.simplify_debts) {
    try {
      suggestions = simplifyDebts(
        members.map((member) => ({
          userId: member.user_id,
          netMinor: balanceByUser.get(member.user_id) ?? 0,
        })),
      )
    } catch {
      suggestions = []
    }
  }
  const addable = (friends.data?.friends ?? [])
    .filter((friend) => !memberIds.has(friend.profile.id))
    .map((friend) => ({
      id: friend.profile.id,
      display_name: friend.profile.display_name,
      avatar_url: friend.profile.avatar_url,
    }))

  const inviteUrl = invite
    ? `${window.location.origin}/join/${invite.token}`
    : null

  async function copyInvite() {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setNotice('Invite link copied.')
    } catch {
      setError('Could not copy the link. Select it manually.')
    }
  }

  function onRemove(userId: string, name: string) {
    if (!window.confirm(`Remove ${name} from this group?`)) return
    setError(null)
    removeMutation.mutate(userId)
  }

  function onLeave() {
    if (!window.confirm('Leave this group? Your history stays with the group.')) return
    setError(null)
    leaveMutation.mutate()
  }

  return (
    <div className="page">
      <header className="page-header group-header">
        <div>
          <p className="eyebrow">{categoryLabel(group.category)}</p>
          <h1>{group.name}</h1>
          {group.description ? <p className="muted">{group.description}</p> : null}
          <div className="badge-row">
            <span className="badge">{members.length} members</span>
            <span className="badge">{group.currency}</span>
            {me ? <span className="badge">You are {me.role}</span> : null}
          </div>
        </div>
        <div className="form-actions">
          <Link className="btn btn-primary" to={`/app/groups/${group.id}/expenses/new`}>
            Add expense
          </Link>
          <Link className="btn btn-ghost" to={`/app/groups/${group.id}/report`}>
            Report
          </Link>
          <button
            className="btn btn-ghost"
            type="button"
            onClick={onLeave}
            disabled={leaveMutation.isPending}
          >
            {leaveMutation.isPending ? 'Leaving...' : 'Leave group'}
          </button>
        </div>
      </header>

      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="detail-grid">
        <section className="card">
          <div className="section-heading">
            <h2>Members</h2>
          </div>
          <ul className="list">
            {members.map((member) => {
              const profile = profiles.get(member.user_id)
              const name = profile?.display_name ?? 'Unknown member'
              const isMe = member.user_id === user?.id
              return (
                <li key={member.user_id} className="list-row">
                  <Avatar name={name} url={profile?.avatar_url} size={34} />
                  <div className="list-row-main">
                    <strong>
                      {name}
                      {isMe ? ' (you)' : ''}
                    </strong>
                    <span className="muted small">Joined {formatDate(member.joined_at)}</span>
                  </div>
                  <span className="badge">{member.role}</span>
                  {isAdmin && !isMe && (member.role !== 'owner' || isOwner) ? (
                    <button
                      className="btn btn-ghost btn-small"
                      type="button"
                      onClick={() => onRemove(member.user_id, name)}
                      disabled={removeMutation.isPending}
                    >
                      Remove
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>

          {isAdmin ? (
            <div className="subsection">
              <h3>Add friends</h3>
              {addable.length > 0 ? (
                <>
                  <MemberPicker
                    options={addable}
                    selected={selectedAdd}
                    onChange={setSelectedAdd}
                  />
                  <button
                    className="btn btn-primary btn-small"
                    type="button"
                    onClick={() => addMutation.mutate(selectedAdd)}
                    disabled={selectedAdd.length === 0 || addMutation.isPending}
                  >
                    {addMutation.isPending ? 'Adding...' : 'Add selected'}
                  </button>
                </>
              ) : (
                <p className="muted small">All of your friends are already in this group.</p>
              )}
            </div>
          ) : null}
        </section>

        <section className="card">
          <div className="section-heading">
            <h2>Balances</h2>
            {members.length > 1 && user ? (
              <button
                className="btn btn-primary btn-small"
                type="button"
                onClick={() => setSettleOpen(true)}
              >
                Settle up
              </button>
            ) : null}
          </div>
          {balances.length === 0 ? (
            <p className="muted">Nothing to settle yet.</p>
          ) : (
            <ul className="list">
              {members.map((member) => {
                const net = balanceByUser.get(member.user_id) ?? 0
                const profile = profiles.get(member.user_id)
                const name = profile?.display_name ?? 'Unknown member'
                return (
                  <li key={member.user_id} className="list-row">
                    <Avatar name={name} url={profile?.avatar_url} size={30} />
                    <span className="list-row-main">{name}</span>
                    <span className={net === 0 ? 'muted' : net > 0 ? 'positive' : 'negative'}>
                      {net === 0 ? 'Settled' : formatInr(net)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          {suggestions.length > 0 ? (
            <div className="subsection">
              <h3>Suggested settlements</h3>
              <ul className="list">
                {suggestions.map((suggestion) => {
                  const from = profiles.get(suggestion.fromUserId)
                  const to = profiles.get(suggestion.toUserId)
                  return (
                    <li
                      key={`${suggestion.fromUserId}-${suggestion.toUserId}`}
                      className="list-row"
                    >
                      <span className="list-row-main">
                        {from?.display_name ?? 'Member'} pays{' '}
                        {to?.display_name ?? 'member'}
                      </span>
                      <span>{formatInr(suggestion.amountMinor)}</span>
                    </li>
                  )
                })}
              </ul>
              <p className="muted small">
                Suggestions only. Recording a settlement is still user-reported.
              </p>
            </div>
          ) : null}
          <p className="muted small">
            Balances are derived from expenses and settlements.{' '}
            <Link to={`/app/groups/${group.id}/expenses`}>View expenses</Link>.
          </p>
        </section>
      </div>

      {settleOpen && user ? (
        <SettleUpDialog
          groupId={group.id}
          title={group.name}
          members={members}
          profiles={profiles}
          balances={balances}
          meId={user.id}
          onClose={() => setSettleOpen(false)}
        />
      ) : null}

      <section className="card">
        <h2>Settlements</h2>
        {user ? <SettlementList groupId={group.id} meId={user.id} /> : null}
      </section>

      {isAdmin ? (
        <section className="card">
          <h2>Invite people</h2>
          <p className="muted">
            Create a link that lets a signed-in person join this group. The link
            expires in 7 days.
          </p>
          <div className="form-actions form-actions-left">
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => inviteMutation.mutate()}
              disabled={inviteMutation.isPending}
            >
              {inviteMutation.isPending ? 'Creating...' : 'Create invite link'}
            </button>
            {inviteUrl ? (
              <button className="btn btn-ghost" type="button" onClick={copyInvite}>
                Copy link
              </button>
            ) : null}
          </div>
          {inviteUrl ? (
            <div className="invite-box">
              <code>{inviteUrl}</code>
              <span className="muted small">
                Expires {formatDate(invite!.expires_at)}
              </span>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
