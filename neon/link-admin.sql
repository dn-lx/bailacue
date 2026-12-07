-- Makes a Neon login a BailaCue administrator.
-- Run after creating the login: psql ... -v email=you@example.com -f neon/link-admin.sql
insert into public.bailacue_web_admins (user_id)
select id from neon_auth."user" where lower(email) = lower(:'email')
on conflict do nothing;
select exists (
  select 1 from public.bailacue_web_admins a join neon_auth."user" u on u.id = a.user_id
  where lower(u.email) = lower(:'email')
) as is_admin;
