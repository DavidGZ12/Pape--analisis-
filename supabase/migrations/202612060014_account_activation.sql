-- Phase 5.3.2: database-enforced account activation state.
begin;
alter table public.profiles add column if not exists previous_role public.app_role;

create or replace function public.rpc_set_profile_active(p_profile_id uuid,p_is_active boolean,p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_actor uuid:=auth.uid();v_actor_role public.app_role;v_existing uuid;v_before public.profiles%rowtype;
begin
 select role into v_actor_role from public.profiles where id=v_actor;
 if v_actor_role is distinct from 'owner' then raise exception 'Only the owner may activate or deactivate accounts'; end if;
 if p_profile_id is null or p_is_active is null then raise exception 'Account and state are required'; end if;
 v_existing:=private.claim_idempotency('rpc_set_profile_active',p_idempotency_key,jsonb_build_object('profile_id',p_profile_id,'active',p_is_active));
 if v_existing is not null then return v_existing; end if;
 select * into v_before from public.profiles where id=p_profile_id for update;
 if not found or v_before.role='owner' then raise exception 'Owner account cannot be deactivated or changed here'; end if;
 if p_is_active then
  if v_before.role='inactive' then
   update public.profiles set role=coalesce(previous_role,'seller'),previous_role=null where id=p_profile_id;
  end if;
 else
  if v_before.role<>'inactive' then
   update public.profiles set previous_role=role,role='inactive' where id=p_profile_id;
  end if;
 end if;
 perform private.finish_idempotency('rpc_set_profile_active',p_idempotency_key,p_profile_id);
 perform private.audit(case when p_is_active then 'user_reactivated' else 'user_deactivated' end,'profiles',p_profile_id,to_jsonb(v_before),jsonb_build_object('active',p_is_active));
 return p_profile_id;
end; $$;

create or replace function public.rpc_set_profile_role(p_profile_id uuid,p_role public.app_role,p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_actor uuid:=auth.uid();v_actor_role public.app_role;v_existing uuid;v_before public.profiles%rowtype;
begin
 select role into v_actor_role from public.profiles where id=v_actor;
 if v_actor_role is distinct from 'owner' then raise exception 'Only the owner may manage roles'; end if;
 if p_role not in ('seller','admin') then raise exception 'This operation cannot create or transfer owner privileges'; end if;
 v_existing:=private.claim_idempotency('rpc_set_profile_role',p_idempotency_key,jsonb_build_object('profile_id',p_profile_id,'role',p_role));
 if v_existing is not null then return v_existing; end if;
 select * into v_before from public.profiles where id=p_profile_id for update;
 if not found or v_before.role in ('owner','inactive') then raise exception 'Profile not found, owner protected or account inactive'; end if;
 update public.profiles set role=p_role where id=p_profile_id;
 perform private.finish_idempotency('rpc_set_profile_role',p_idempotency_key,p_profile_id);
 perform private.audit('profile_role_changed','profiles',p_profile_id,to_jsonb(v_before),jsonb_build_object('role',p_role));
 return p_profile_id;
end; $$;

revoke all on function public.rpc_set_profile_active(uuid,boolean,uuid) from public,anon;
grant execute on function public.rpc_set_profile_active(uuid,boolean,uuid) to authenticated;
commit;
