import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert } from '../components/Alert'
import { FriendExpenseForm } from '../components/FriendExpenseForm'
import { supabase } from '../lib/supabase'
import { listExpenseCategories } from '../lib/expenses'

export function FriendExpensePage() {
  const { friendId } = useParams<{ friendId: string }>()
  const { user, profile } = useAuth()

  const friend = useQuery({
    queryKey: ['public-profile', friendId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_profiles')
        .select('*')
        .eq('id', friendId!)
        .maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) throw new Error('This person is not an accepted friend.')
      return data
    },
    enabled: Boolean(friendId),
  })

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: listExpenseCategories,
  })

  if (friend.isLoading || categories.isLoading) {
    return <div className="page"><p className="muted">Loading...</p></div>
  }
  if (friend.isError || !friend.data) {
    return (
      <div className="page page-narrow">
        <Alert>This person is not an accepted friend.</Alert>
      </div>
    )
  }
  if (!categories.data || !user) {
    return <div className="page"><p className="muted">Loading form...</p></div>
  }

  const me = {
    id: user.id,
    display_name: profile?.display_name ?? user.email ?? 'You',
    avatar_url: profile?.avatar_url,
  }

  return (
    <FriendExpenseForm
      mode="create"
      meId={user.id}
      people={[me, friend.data]}
      categories={categories.data}
    />
  )
}
