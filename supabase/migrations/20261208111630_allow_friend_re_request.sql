-- Allow a new friend request after a previous request was rejected or cancelled.
-- Accepted/blocked/pending pairs remain unique; rejected/cancelled rows are history.

drop index if exists public.friendships_pair_unique;

create unique index friendships_active_pair_unique
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id))
  where status in ('pending', 'accepted', 'blocked');
