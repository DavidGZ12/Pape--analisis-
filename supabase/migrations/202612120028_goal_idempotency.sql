begin;
alter table public.monthly_goal_history add column request_key uuid;
create unique index monthly_goal_actor_request on public.monthly_goal_history(recorded_by,request_key)
where request_key is not null;
create function public.rpc_save_monthly_goal_once(p_month date,p_sales numeric,p_profit numeric,p_margin numeric,p_reason text,p_request_key uuid)
returns bigint language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_entry public.monthly_goal_history%rowtype;
begin
  if not coalesce(public.is_active_business_account(),false)
     or not coalesce(public.is_owner_or_admin(),false) or auth.uid() is null then
    raise exception 'Administrative planning only' using errcode='42501';
  end if;
  if p_request_key is null or p_month is null or not (p_month between date '2000-01-01' and date '2100-12-01')
     or extract(day from p_month)<>1
     or p_sales is null or not (p_sales between 0 and 999999999999.99) or scale(p_sales)>2
     or p_profit is null or not (p_profit between 0 and 999999999999.99) or scale(p_profit)>2
     or p_margin is null or not (p_margin between 0 and 100) or scale(p_margin)>2
     or p_reason is null or length(btrim(p_reason)) not between 1 and 200 then
    raise exception 'Invalid monthly goal' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||p_request_key::text,0));
  select * into v_entry from public.monthly_goal_history where recorded_by=auth.uid() and request_key=p_request_key;
  if found then
    if (v_entry.month,v_entry.sales_goal,v_entry.profit_goal,v_entry.margin_goal,v_entry.reason)
       is distinct from (p_month,p_sales,p_profit,p_margin,btrim(p_reason)) then
      raise exception 'Request key payload differs' using errcode='22023';
    end if;
    return v_entry.id;
  end if;
  insert into public.monthly_goal_history(month,sales_goal,profit_goal,margin_goal,reason,recorded_by,request_key)
    values(p_month,p_sales,p_profit,p_margin,btrim(p_reason),auth.uid(),p_request_key)
    returning id into v_entry.id;
  return v_entry.id;
end;
$$;
revoke all on function public.rpc_save_monthly_goal_once(date,numeric,numeric,numeric,text,uuid) from public,anon;
grant execute on function public.rpc_save_monthly_goal_once(date,numeric,numeric,numeric,text,uuid) to authenticated;
commit;
