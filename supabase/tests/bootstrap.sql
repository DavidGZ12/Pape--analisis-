do $$
begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create table auth.users(
  id uuid primary key,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create or replace function auth.jwt() returns jsonb
language sql stable
as $jwt$
  select coalesce(
    nullif(current_setting('request.jwt.claim',true),''),
    nullif(current_setting('request.jwt.claims',true),'')
  )::jsonb
$jwt$;
create or replace function auth.uid() returns uuid
language sql stable
as $uid$ select nullif(auth.jwt()->>'sub','')::uuid $uid$;
grant usage on schema auth to anon,authenticated,service_role;
grant execute on function auth.jwt() to anon,authenticated,service_role;
grant execute on function auth.uid() to anon,authenticated,service_role;
grant select,insert,update,delete on auth.users to service_role;
