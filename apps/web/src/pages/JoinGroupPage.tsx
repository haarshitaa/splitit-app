import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { acceptGroupInvite, getInvitePreview } from '../lib/data'
import { Alert } from '../components/Alert'
import { formatDate } from '../lib/format'

export function JoinGroupPage() {
  const { token } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const preview = useQuery({
    queryKey: ['invite-preview', token],
    queryFn: () => getInvitePreview(token!),
    enabled: Boolean(token),
    retry: false,
  })

  const accept = useMutation({
    mutationFn: () => acceptGroupInvite(token!),
    onSuccess: async (groupId) => {
      await queryClient.invalidateQueries({ queryKey: ['groups'] })
      navigate(`/app/groups/${groupId}`, { replace: true })
    },
  })

  return (
    <div className="page page-narrow">
      <div className="card">
        {preview.isLoading ? (
          <p className="muted">Checking this invite...</p>
        ) : preview.isError ? (
          <>
            <Alert>This invitation is invalid, expired, or already used.</Alert>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => navigate('/app')}
            >
              Back to dashboard
            </button>
          </>
        ) : preview.data ? (
          <>
            <p className="eyebrow">Group invite</p>
            <h1>Join {preview.data.group_name}</h1>
            <p className="muted">
              {preview.data.member_count} member
              {preview.data.member_count === 1 ? '' : 's'} · link expires{' '}
              {formatDate(preview.data.expires_at)}
            </p>
            {accept.isError ? <Alert>{(accept.error as Error).message}</Alert> : null}
            <div className="form-actions form-actions-left">
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => accept.mutate()}
                disabled={accept.isPending}
              >
                {accept.isPending ? 'Joining...' : 'Join group'}
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => navigate('/app')}
              >
                Not now
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
