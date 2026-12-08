-- Never expose anonymised/deleted profiles through the public projection.

create or replace view public.public_profiles
with (security_invoker = false)
as
select p.id, p.display_name, p.avatar_url, p.created_at
from public.profiles p
where p.deleted_at is null
  and public.can_view_profile(p.id);

grant select on public.public_profiles to authenticated;
revoke all on public.public_profiles from anon;
