-- Durable, owner-only coordination for Auth + PostgreSQL user creation.
-- Auth and Postgres cannot share a transaction; this records retry/compensation state.
begin;

create table public.user_admin_operations (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null references public.profiles(id),
  idempotency_key uuid not null,
  email text not null check (email=lower(trim(email)) and length(email)<=254),
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  requested_role public.app_role not null check (requested_role in ('seller','admin')),
  auth_user_id uuid,
  state text not null default 'started' check (state in ('started','auth_created','role_applied','completed','compensation_pending','compensated','failed')),
  last_error text check (last_error is null or length(last_error)<=180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(requested_by,idempotency_key)
);
create unique index user_admin_operation_email_active_idx on public.user_admin_operations(email)
  where state not in ('compensated','failed');
create index user_admin_operations_actor_date_idx on public.user_admin_operations(requested_by,created_at desc);
alter table public.user_admin_operations enable row level security;
create policy "owner reads user admin operations" on public.user_admin_operations
  for select to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='owner'));
revoke all on public.user_admin_operations from public,anon,authenticated;
grant select on public.user_admin_operations to authenticated;

create or replace function public.rpc_begin_user_creation(
  p_email text,p_display_name text,p_role public.app_role,p_idempotency_key uuid
) returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_existing uuid;v_id uuid;v_email text:=lower(trim(coalesce(p_email,'')));
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role is distinct from 'owner' then raise exception 'Only the owner may administer accounts'; end if;
  if p_idempotency_key is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or length(v_email)>254 or length(trim(coalesce(p_display_name,''))) not between 1 and 120
     or p_role is null or p_role not in ('seller','admin') then raise exception 'Invalid user creation request'; end if;
  v_existing:=private.claim_idempotency('rpc_begin_user_creation',p_idempotency_key,
    jsonb_build_object('email',v_email,'display_name',trim(p_display_name),'role',p_role));
  if v_existing is not null then return v_existing; end if;
  if exists(select 1 from public.user_admin_operations o where o.email=v_email and o.state not in ('compensated','failed')) then
    raise exception 'An active user creation request already exists for this email';
  end if;
  insert into public.user_admin_operations(requested_by,idempotency_key,email,display_name,requested_role)
    values(v_actor,p_idempotency_key,v_email,trim(p_display_name),p_role) returning id into v_id;
  perform private.finish_idempotency('rpc_begin_user_creation',p_idempotency_key,v_id);
  perform private.audit('user_creation_started','user_admin_operations',v_id,null,
    jsonb_build_object('email',v_email,'role',p_role,'display_name',trim(p_display_name)));
  return v_id;
end; $$;

create or replace function public.rpc_update_user_creation(
  p_operation_id uuid,p_auth_user_id uuid,p_state text,p_last_error text default null
) returns text language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_actor uuid:=auth.uid();v_role public.app_role;v_before public.user_admin_operations%rowtype;v_allowed boolean:=false;
begin
  select role into v_role from public.profiles where id=v_actor;
  if v_actor is null or v_role is distinct from 'owner' then raise exception 'Only the owner may administer accounts'; end if;
  if p_operation_id is null or p_state not in ('auth_created','role_applied','completed','compensation_pending','compensated','failed')
    or length(coalesce(p_last_error,''))>180 then raise exception 'Invalid user creation state'; end if;
  select * into v_before from public.user_admin_operations where id=p_operation_id and requested_by=v_actor for update;
  if not found then raise exception 'User creation operation not found'; end if;
  if p_auth_user_id is not null and v_before.auth_user_id is not null and v_before.auth_user_id is distinct from p_auth_user_id then
    raise exception 'Auth account does not match the recorded operation';
  end if;
  if p_state=v_before.state and coalesce(p_auth_user_id,v_before.auth_user_id) is not distinct from v_before.auth_user_id then
    return v_before.state;
  end if;
  v_allowed := (v_before.state='started' and p_state in ('auth_created','compensation_pending','failed'))
    or (v_before.state='auth_created' and p_state in ('role_applied','completed','compensation_pending','failed'))
    or (v_before.state='role_applied' and p_state in ('completed','compensation_pending','failed'))
    or (v_before.state='compensation_pending' and p_state in ('compensation_pending','compensated'));
  if not v_allowed then raise exception 'Invalid user creation state transition'; end if;
  if p_state in ('auth_created','role_applied','completed','compensation_pending')
     and coalesce(p_auth_user_id,v_before.auth_user_id) is null then raise exception 'Auth user id is required for this state'; end if;
  if p_state='auth_created' and not exists(select 1 from public.profiles p where p.id=coalesce(p_auth_user_id,v_before.auth_user_id)) then
    raise exception 'Auth profile has not been created';
  end if;
  if p_state='role_applied' and not exists(select 1 from public.profiles p where p.id=coalesce(p_auth_user_id,v_before.auth_user_id) and p.role=v_before.requested_role) then
    raise exception 'Requested role is not persisted';
  end if;
  if p_state='completed' and not exists(select 1 from public.profiles p where p.id=coalesce(p_auth_user_id,v_before.auth_user_id) and p.role=v_before.requested_role) then
    raise exception 'Completed account does not match the requested role';
  end if;
  if p_state='compensated' and exists(select 1 from public.profiles p where p.id=coalesce(p_auth_user_id,v_before.auth_user_id)) then
    raise exception 'Auth account still has a database profile';
  end if;
  update public.user_admin_operations set auth_user_id=coalesce(p_auth_user_id,auth_user_id),state=p_state,
    last_error=nullif(trim(coalesce(p_last_error,'')),''),updated_at=now() where id=p_operation_id;
  perform private.audit('user_creation_'||p_state,'user_admin_operations',p_operation_id,to_jsonb(v_before),
    jsonb_build_object('state',p_state,'auth_user_id',coalesce(p_auth_user_id,v_before.auth_user_id),'last_error',nullif(trim(coalesce(p_last_error,'')),'')));
  return p_state;
end; $$;

revoke all on function public.rpc_begin_user_creation(text,text,public.app_role,uuid) from public,anon;
revoke all on function public.rpc_update_user_creation(uuid,uuid,text,text) from public,anon;
grant execute on function public.rpc_begin_user_creation(text,text,public.app_role,uuid) to authenticated;
grant execute on function public.rpc_update_user_creation(uuid,uuid,text,text) to authenticated;
commit;
