import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { Avatar } from '../components/Avatar'
import { EmptyState } from '../components/EmptyState'
import { TextField } from '../components/TextField'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { loadFriendBalances } from '../lib/friendBalances'
import {
  cancelFriendRequest,
  loadFriendsData,
  removeFriend,
  respondFriendRequest,
  searchUsers,
  sendFriendRequest,
} from '../lib/data'
import { formatDate, formatInr } from '../lib/format'

export function FriendsPage() {
  const { user, profile } = useAuth()
  const queryClient = useQueryClient()

  const friends = useQuery({
    queryKey: ['friends', user?.id],
    queryFn: () => loadFriendsData(user!.id),
    enabled: Boolean(user),
  })

  const balances = useQuery({
    queryKey: ['friend-balances', user?.id],
    queryFn: () => loadFriendBalances(user!.id),
    enabled: Boolean(user),
  })

  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query.trim(), 300)
  const search = useQuery({
    queryKey: ['user-search', debouncedQuery],
    queryFn: () => searchUsers(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
  })

  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['friends', user?.id] })
    await queryClient.invalidateQueries({ queryKey: ['friend-balances', user?.id] })
    await queryClient.invalidateQueries({ queryKey: ['user-search'] })
  }

  const addMutation = useMutation({
    mutationFn: (addresseeId: string) => sendFriendRequest(user!.id, addresseeId),
    onSuccess: async () => {
      setNotice('Friend request sent.')
      setError(null)
      await refresh()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const respondMutation = useMutation({
    mutationFn: (input: { id: string; action: 'accepted' | 'rejected' }) =>
      respondFriendRequest(input.id, input.action),
    onSuccess: async () => {
      setNotice('Request updated.')
      setError(null)
      await refresh()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelFriendRequest(id),
    onSuccess: async () => {
      setNotice('Request cancelled.')
      await refresh()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const removeMutation = useMutation({
    mutationFn: (otherUserId: string) => removeFriend(otherUserId),
    onSuccess: async () => {
      setNotice('Friend removed.')
      await refresh()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  function onRemove(otherUserId: string, name: string) {
    if (!window.confirm(`Remove ${name} from your friends?`)) return
    setError(null)
    removeMutation.mutate(otherUserId)
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Friends</p>
          <h1>People you split with</h1>
          <p className="muted">
            Signed in as {profile?.display_name ?? user?.email}.
          </p>
        </div>
      </header>

      {error ? <Alert>{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <section className="card">
        <h2>Find people</h2>
        <TextField
          id="friendSearch"
          label="Search by name or exact email"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name or email"
          autoComplete="off"
        />
        {query.trim().length > 0 && query.trim().length < 2 ? (
          <p className="muted small">Type at least 2 characters.</p>
        ) : null}
        {search.isFetching ? <p className="muted small">Searching...</p> : null}
        {search.data && search.data.length > 0 ? (
          <ul className="list">
            {search.data.map((result) => (
              <li key={result.user_id} className="list-row">
                <Avatar name={result.display_name} url={result.avatar_url} size={34} />
                <div className="list-row-main">
                  <strong>{result.display_name}</strong>
                  <span className="muted small">{result.email_masked}</span>
                </div>
                {result.is_friend ? (
                  <span className="badge badge-success">Friend</span>
                ) : result.request_pending ? (
                  <span className="badge badge-warning">Pending</span>
                ) : (
                  <button
                    className="btn btn-primary btn-small"
                    type="button"
                    onClick={() => addMutation.mutate(result.user_id)}
                    disabled={addMutation.isPending}
                  >
                    Add friend
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : search.data && debouncedQuery.length >= 2 && !search.isFetching ? (
          <p className="muted small">No users matched that search.</p>
        ) : null}
        <p className="muted small">
          Email results are masked. Exact email matches are allowed; names are
          prefix-matched.
        </p>
      </section>

      <section className="card">
        <h2>Incoming requests</h2>
        {friends.data?.incoming.length ? (
          <ul className="list">
            {friends.data.incoming.map(({ friendship, profile: person }) => (
              <li key={friendship.id} className="list-row">
                <Avatar name={person.display_name} url={person.avatar_url} size={34} />
                <div className="list-row-main">
                  <strong><Link to={`/app/friends/${person.id}`}>{person.display_name}</Link></strong>
                  <span className="muted small">wants to be friends</span>
                </div>
                <button
                  className="btn btn-primary btn-small"
                  type="button"
                  onClick={() =>
                    respondMutation.mutate({ id: friendship.id, action: 'accepted' })
                  }
                  disabled={respondMutation.isPending}
                >
                  Accept
                </button>
                <button
                  className="btn btn-ghost btn-small"
                  type="button"
                  onClick={() =>
                    respondMutation.mutate({ id: friendship.id, action: 'rejected' })
                  }
                  disabled={respondMutation.isPending}
                >
                  Reject
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No incoming requests.</p>
        )}
      </section>

      <section className="card">
        <h2>Sent requests</h2>
        {friends.data?.outgoing.length ? (
          <ul className="list">
            {friends.data.outgoing.map(({ friendship, profile: person }) => (
              <li key={friendship.id} className="list-row">
                <Avatar name={person.display_name} url={person.avatar_url} size={34} />
                <div className="list-row-main">
                  <strong><Link to={`/app/friends/${person.id}`}>{person.display_name}</Link></strong>
                  <span className="muted small">Waiting for a response</span>
                </div>
                <button
                  className="btn btn-ghost btn-small"
                  type="button"
                  onClick={() => cancelMutation.mutate(friendship.id)}
                  disabled={cancelMutation.isPending}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No pending requests sent.</p>
        )}
      </section>

      <section className="card">
        <h2>Your friends</h2>
        {friends.isLoading ? (
          <p className="muted">Loading friends...</p>
        ) : friends.data?.friends.length ? (
          <ul className="list">
            {friends.data.friends.map(({ friendship, profile: person }) => {
              const net = balances.data?.[person.id] ?? 0
              return (
                <li key={person.id} className="list-row">
                  <Avatar name={person.display_name} url={person.avatar_url} size={34} />
                  <div className="list-row-main">
                    <strong><Link to={`/app/friends/${person.id}`}>{person.display_name}</Link></strong>
                    <span className="muted small">
                      Friends since {formatDate(friendship.responded_at ?? friendship.created_at)}
                    </span>
                  </div>
                  <div className="friend-balance">
                    <span className={net === 0 ? 'muted' : net > 0 ? 'positive' : 'negative'}>
                      {net === 0 ? 'Settled' : formatInr(net)}
                    </span>
                    <span className="muted small">
                      {net === 0 ? 'all square' : net > 0 ? 'owes you' : 'you owe'}
                    </span>
                  </div>
                  <Link
                    className="btn btn-primary btn-small"
                    to={`/app/friends/${person.id}/expenses/new`}
                  >
                    Add expense
                  </Link>
                  <button
                    className="btn btn-ghost btn-small"
                    type="button"
                    onClick={() => onRemove(person.id, person.display_name)}
                    disabled={removeMutation.isPending}
                  >
                    Remove
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <EmptyState
            title="No friends yet"
            description="Search for someone above and send a request."
          />
        )}
        <p className="muted small">
          Balances include direct and group expenses plus settlements. Positive
          means they owe you.
        </p>
      </section>
    </div>
  )
}
