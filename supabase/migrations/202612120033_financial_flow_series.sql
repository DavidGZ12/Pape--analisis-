begin;
create function public.rpc_financial_flow_series(p_from date,p_to date,p_grain text default 'month')
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare a timestamptz; b timestamptz;
begin
  if not coalesce(public.is_active_business_account(),false) or not coalesce(public.is_owner_or_admin(),false) then
    raise exception 'Administrative analytics only' using errcode='42501';
  end if;
  if p_from is null or p_to is null or p_to-p_from not between 0 and 3653
     or p_to>(now() at time zone 'America/Mexico_City')::date
     or p_grain is null or p_grain not in ('day','month','year')
     or (p_grain='day' and p_to-p_from>366) then
    raise exception 'Invalid flow query' using errcode='22023';
  end if;
  a:=p_from::timestamp at time zone 'America/Mexico_City';
  b:=(p_to+1)::timestamp at time zone 'America/Mexico_City';
  return (
    with events as materialized (
      select (s.created_at at time zone 'America/Mexico_City')::date effective_on,
        s.payment_method method,'sale' kind,s.total amount from public.sales s
      where s.created_at>=a and s.created_at<b
      union all
      select (s.cancelled_at at time zone 'America/Mexico_City')::date,s.payment_method,'cancel',
         -greatest(s.total-coalesce(r.amount,0),0)
      from public.sales s left join lateral (
        select sum(r.amount) amount from public.returns r where r.sale_id=s.id and r.created_at<=s.cancelled_at
      ) r on true
      where s.status='cancelled' and s.cancelled_at>=a and s.cancelled_at<b
      union all
      select (r.created_at at time zone 'America/Mexico_City')::date,s.payment_method,'refund',-r.amount
      from public.returns r join public.sales s on s.id=r.sale_id where r.created_at>=a and r.created_at<b
      union all
      select e.occurred_on,e.payment_method,e.kind::text,
        case when e.kind in ('other_income','capital_contribution') then e.amount else -e.amount end
      from public.financial_entries_effective e where e.occurred_on between p_from and p_to
       and e.kind in ('other_income','capital_contribution','operating_expense','equipment_investment','owner_withdrawal')
      union all
      select (p.created_at at time zone 'America/Mexico_City')::date,p.payment_method,'purchase',-p.subtotal
      from public.purchase_orders p where p.status='received' and p.created_at>=a and p.created_at<b
    ), by_method as (
      select coalesce(method,'unspecified') method,
        sum(greatest(amount,0))::text inflow,sum(greatest(-amount,0))::text outflow,sum(amount)::text net
      from events group by 1
    ), by_period as (
      select date_trunc(p_grain,effective_on::timestamp)::date bucket,
        sum(greatest(amount,0))::text inflow,sum(greatest(-amount,0))::text outflow,sum(amount)::text net,
        coalesce(sum(amount) filter(where kind='capital_contribution'),0)::text capital_in,
        coalesce(-sum(amount) filter(where kind='owner_withdrawal'),0)::text capital_out
      from events group by 1
    ), cash_checks as (
      select count(*) filter(where counted_amount<>expected_amount) deviations,
        coalesce(sum(abs(counted_amount-expected_amount)),0)::text absolute_gap
      from public.cash_sessions where closed_at>=a and closed_at<b
        and counted_amount is not null and expected_amount is not null
    )
    select jsonb_build_object(
      'methods',coalesce((select jsonb_agg(to_jsonb(m) order by method) from by_method m),'[]'::jsonb),
      'series',coalesce((select jsonb_agg(to_jsonb(p) order by bucket) from by_period p),'[]'::jsonb),
      'cash_checks',(select to_jsonb(c) from cash_checks c)
    )
  );
end;
$$;
revoke all on function public.rpc_financial_flow_series(date,date,text) from public,anon;
grant execute on function public.rpc_financial_flow_series(date,date,text) to authenticated;
commit;
