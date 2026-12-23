-- Corrective migration: PostgREST supplies the JWT as request.jwt.claims JSON.
-- The earlier per-claim GUC check rejects valid service_role requests on current Supabase.
begin;
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_role public.app_role;
  jwt_role text := auth.jwt()->>'role';
begin
  if tg_op = 'INSERT' then
    if new.role = 'seller' then return new; end if;
    if jwt_role = 'service_role' and new.role = 'owner'
       and not exists (select 1 from public.profiles where role='owner') then
      return new;
    end if;
    select role into actor_role from public.profiles where id=auth.uid();
    if actor_role is distinct from 'owner' then raise exception 'Only an owner may create a privileged profile'; end if;
    return new;
  end if;
  if new.role is distinct from old.role then
    if jwt_role = 'service_role' and new.role = 'owner'
       and not exists (select 1 from public.profiles where role='owner' and id is distinct from new.id) then
      return new;
    end if;
    select role into actor_role from public.profiles where id=auth.uid();
    if actor_role is distinct from 'owner' then raise exception 'Only an owner may change profile roles'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.protect_profile_role() from public, anon, authenticated;
create or replace function public.bootstrap_first_owner(target_user uuid)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  existing_owner uuid;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'Only the Supabase service role may bootstrap the first owner';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('papeleria-leon-bauer:first-owner',0));
  select id into existing_owner from public.profiles where role='owner' limit 1;
  if existing_owner is not null then raise exception 'An owner is already configured'; end if;
  if not exists (select 1 from auth.users where id=target_user) then raise exception 'Target auth user does not exist'; end if;
  update public.profiles set role='owner',display_name=coalesce(nullif(display_name,''),'Owner') where id=target_user;
  if not found then insert into public.profiles(id,display_name,role) values(target_user,'Owner','owner'); end if;
end;
$$;
revoke all on function public.bootstrap_first_owner(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_first_owner(uuid) to service_role;
commit;
