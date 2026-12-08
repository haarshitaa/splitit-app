import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Database } from '@splitit/shared'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { MemberPicker } from '../components/MemberPicker'
import { TextField } from '../components/TextField'
import { createGroup, loadFriendsData } from '../lib/data'
import { GROUP_CATEGORIES } from '../lib/format'

type Category = Database['public']['Enums']['group_category']

export function CreateGroupPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const friends = useQuery({
    queryKey: ['friends', user?.id],
    queryFn: () => loadFriendsData(user!.id),
    enabled: Boolean(user),
  })

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<Category>('general')
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const createGroupMutation = useMutation({
    mutationFn: createGroup,
    onSuccess: async (groupId) => {
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      navigate(`/app/groups/${groupId}`, { replace: true })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (name.trim().length === 0) {
      setError('Give the group a name.')
      return
    }

    createGroupMutation.mutate({
      name: name.trim(),
      description: description.trim() || undefined,
      category,
      memberIds,
    })
  }

  const friendOptions = (friends.data?.friends ?? []).map((friend) => ({
    id: friend.profile.id,
    display_name: friend.profile.display_name,
    avatar_url: friend.profile.avatar_url,
  }))

  return (
    <div className="page page-narrow">
      <header className="page-header">
        <div>
          <p className="eyebrow">New group</p>
          <h1>Create a group</h1>
          <p className="muted">You can add more people later.</p>
        </div>
      </header>

      <form className="card stack" onSubmit={onSubmit}>
        {error ? <Alert>{error}</Alert> : null}

        <TextField
          id="groupName"
          label="Group name"
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Goa trip, Flat 4B, Movie night..."
        />

        <div className="field">
          <label htmlFor="groupCategory">Category</label>
          <select
            id="groupCategory"
            className="input"
            value={category}
            onChange={(event) => setCategory(event.target.value as Category)}
          >
            {GROUP_CATEGORIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="groupDescription">Description (optional)</label>
          <textarea
            id="groupDescription"
            className="input textarea"
            maxLength={1000}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this group for?"
          />
        </div>

        <div className="field">
          <label>Members</label>
          {friends.isLoading ? (
            <p className="muted small">Loading friends...</p>
          ) : (
            <MemberPicker
              options={friendOptions}
              selected={memberIds}
              onChange={setMemberIds}
              emptyLabel="Add friends first, then invite them here."
            />
          )}
        </div>

        <div className="form-actions">
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => navigate('/app/groups')}
          >
            Cancel
          </button>
          <button
            className="btn btn-primary"
            type="submit"
            disabled={createGroupMutation.isPending}
          >
            {createGroupMutation.isPending ? 'Creating...' : 'Create group'}
          </button>
        </div>
      </form>
    </div>
  )
}
