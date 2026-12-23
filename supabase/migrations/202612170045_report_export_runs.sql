begin;
-- A single INSERT ... SELECT captures the source under one MVCC statement snapshot.
-- Only guarded RPCs can access these transient rows. Administrative source policies
-- grant owners/admins the same rows for the fixed specifications below.
create table private.report_export_runs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '15 minutes',
  row_count bigint not null default 0,
  amount_total numeric
);
create table private.report_export_rows (
  run_id uuid not null references private.report_export_runs(id) on delete cascade,
  ordinal bigint not null,
  source_id uuid not null,
  data jsonb not null,
  primary key(run_id,ordinal),
  unique(run_id,source_id)
);
create index on private.report_export_runs(expires_at);
revoke all on private.report_export_runs,private.report_export_rows from public,anon,authenticated;

create function public.rpc_create_report_export(
 p_module text,p_from date default null,p_to date default null,
 p_method text default null,p_category text default null,p_query text default null
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,private,pg_temp as $$
declare
 v_spec text[]; v_filter text:='true'; v_kind public.financial_entry_kind;
 v_start timestamptz:=p_from::timestamp at time zone 'America/Mexico_City';
 v_end timestamptz:=(p_to+1)::timestamp at time zone 'America/Mexico_City';
 v_run uuid; v_count bigint; v_sum numeric; v_amount text;
begin
 if auth.uid() is null or not coalesce(public.is_active_business_account(),false)
    or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative export only' using errcode='42501';
 end if;
 if p_from>p_to or length(p_query)>80 or length(p_category)>80
    or (p_method is not null and p_method not in ('cash','card','transfer')) then
   raise exception 'Invalid export filters' using errcode='22023';
 end if;
 v_spec:=case p_module
  when 'inventory' then array['products','id,sku,name,stock,min_stock,sale_price,unit']
  when 'purchases' then array['purchase_orders','id,reference,created_at,status,payment_method,subtotal','created_at']
  when 'sales' then array['sales','id,created_at,status,payment_method,total','created_at']
  when 'cash' then array['cash_sessions','id,opened_at,closed_at,opening_amount,expected_amount,counted_amount','opened_at']
  when 'purchase-lines' then array['export_purchase_lines','*','created_at']
  when 'sale-lines' then array['export_sale_lines','*','created_at']
  when 'refund-lines' then array['export_refund_lines','*','created_at']
  when 'cancellations' then array['export_cancellation_totals','*','created_at']
 end;
 if p_module='inventory' then
   v_filter:='is_active and ($6 is null or strpos(lower(sku),lower($6))>0)';
 elsif v_spec[3] is not null then
   v_filter:=format('($1 is null or %1$I >= $1) and ($2 is null or %1$I < $2)',v_spec[3]);
   if p_module<>'cash' then v_filter:=v_filter||' and ($5 is null or payment_method=$5)'; end if;
 elsif p_module in ('income','expenses','investments','capital') then
   v_spec:=array['financial_entry_history','id,occurred_on,kind,category,description,amount,original_amount,payment_method,reference,correction_reason'];
   v_kind:=(case p_module when 'income' then 'other_income' when 'expenses' then 'operating_expense'
       when 'investments' then 'equipment_investment' end)::public.financial_entry_kind;
   v_filter:='(($8 is not null and kind=$8) or ($8 is null and kind in (''capital_contribution'',''owner_withdrawal'')))
      and ($3 is null or occurred_on >= $3) and ($4 is null or occurred_on <= $4)
      and ($5 is null or payment_method = $5) and ($7 is null or category = $7)
      and ($6 is null or strpos(lower(category),lower($6))>0
       or strpos(lower(description),lower($6))>0 or strpos(lower(reference),lower($6))>0)';
 else
   raise exception 'Invalid export module' using errcode='22023';
 end if;
 -- Serialize admission and cleanup, including across different accounts.
 perform pg_advisory_xact_lock(534045);
 delete from private.report_export_runs where expires_at<=now();
 if (select count(*) from private.report_export_runs)>=10
    or (select count(*) from private.report_export_runs where actor_id=auth.uid())>=2 then
   raise exception 'Export capacity reached' using errcode='54000';
 end if;
 insert into private.report_export_runs(actor_id) values(auth.uid()) returning id into v_run;
 execute format(
   'insert into private.report_export_rows(run_id,ordinal,source_id,data)
    select $9,row_number() over(order by x.id),x.id,to_jsonb(x)
    from (select %s from public.%I where %s order by id limit 150001) x',
    v_spec[2],v_spec[1],v_filter)
 using v_start,v_end,p_from,p_to,p_method,p_query,p_category,v_kind,v_run;
 get diagnostics v_count=row_count;
 if v_count>150000 then raise exception 'Export row limit exceeded' using errcode='54000'; end if;
 v_amount:=case p_module
   when 'purchases' then 'subtotal' when 'sales' then 'total'
   when 'purchase-lines' then 'line_total' when 'sale-lines' then 'line_total'
   when 'refund-lines' then 'refund_amount' when 'cancellations' then 'cancellation_amount'
   when 'income' then 'amount' when 'expenses' then 'amount'
   when 'investments' then 'amount' when 'capital' then 'amount' end;
 if v_amount is not null then
   select coalesce(sum((data->>v_amount)::numeric),0) into v_sum
   from private.report_export_rows where run_id=v_run;
 end if;
 update private.report_export_runs set row_count=v_count,amount_total=v_sum where id=v_run;
 return jsonb_build_object('id',v_run,'count',v_count,'amount_column',v_amount,'amount_total',v_sum::text);
end;
$$;

create function public.rpc_read_report_export(p_run uuid,p_after bigint default 0,p_limit integer default 500)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,private,pg_temp as $$
declare v_result jsonb;
begin
 if auth.uid() is null or not coalesce(public.is_active_business_account(),false)
    or not coalesce(public.is_owner_or_admin(),false) then
   raise exception 'Administrative export only' using errcode='42501';
 end if;
 if p_after is null or p_after<0 or p_limit is null or p_limit not between 1 and 500 then
   raise exception 'Invalid export page' using errcode='22023';
 end if;
 if not exists(select 1 from private.report_export_runs where id=p_run and actor_id=auth.uid() and expires_at>now()) then
   raise exception 'Export unavailable' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(data order by ordinal),'[]'::jsonb) into v_result from (
   select ordinal,data from private.report_export_rows where run_id=p_run and ordinal>p_after
   order by ordinal limit p_limit
 ) page;
 return v_result;
end;
$$;

create function public.rpc_release_report_export(p_run uuid)
returns boolean language plpgsql security definer
set search_path=pg_catalog,public,private,pg_temp as $$
begin
 -- A deactivated user may release their own data without reading it.
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from private.report_export_runs where id=p_run and actor_id=auth.uid();
 return found;
end;
$$;
revoke all on function public.rpc_create_report_export(text,date,date,text,text,text),
 public.rpc_read_report_export(uuid,bigint,integer),public.rpc_release_report_export(uuid) from public,anon;
grant execute on function public.rpc_create_report_export(text,date,date,text,text,text),
 public.rpc_read_report_export(uuid,bigint,integer),public.rpc_release_report_export(uuid) to authenticated;
commit;
