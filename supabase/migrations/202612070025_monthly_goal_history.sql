begin;
create table public.monthly_goal_history (
  id bigint generated always as identity primary key,
  month date not null check (extract(day from month)=1),
  sales_goal numeric(14,2) not null check (sales_goal >= 0),
  profit_goal numeric(14,2) not null check (profit_goal >= 0),
  margin_goal numeric(5,2) not null check (margin_goal between 0 and 100),
  reason text not null check (length(btrim(reason)) between 1 and 200),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default clock_timestamp()
);
create index monthly_goal_history_month_id on public.monthly_goal_history(month,id desc);
alter table public.monthly_goal_history enable row level security;
revoke all on public.monthly_goal_history from public,anon,authenticated;
grant select on public.monthly_goal_history to authenticated;
create policy read_admin_monthly_goals on public.monthly_goal_history for select to authenticated
using (public.is_active_business_account() and public.is_owner_or_admin());

create function public.rpc_save_monthly_goal(p_month date,p_sales numeric,p_profit numeric,p_margin numeric,p_reason text)
returns bigint language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_id bigint;
begin
  if not coalesce(public.is_active_business_account(),false)
     or not coalesce(public.is_owner_or_admin(),false) or auth.uid() is null then
    raise exception 'Administrative planning only' using errcode='42501';
  end if;
  if p_month is null or not (p_month between date '2000-01-01' and date '2100-12-01')
     or extract(day from p_month)<>1
     or p_sales is null or not (p_sales between 0 and 999999999999.99) or scale(p_sales)>2
     or p_profit is null or not (p_profit between 0 and 999999999999.99) or scale(p_profit)>2
     or p_margin is null or not (p_margin between 0 and 100) or scale(p_margin)>2
     or p_reason is null or length(btrim(p_reason)) not between 1 and 200 then
    raise exception 'Invalid monthly goal' using errcode='22023';
  end if;
  insert into public.monthly_goal_history(month,sales_goal,profit_goal,margin_goal,reason,recorded_by)
    values(p_month,p_sales,p_profit,p_margin,btrim(p_reason),auth.uid())
    returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.rpc_save_monthly_goal(date,numeric,numeric,numeric,text) from public,anon;
grant execute on function public.rpc_save_monthly_goal(date,numeric,numeric,numeric,text) to authenticated;
commit;
