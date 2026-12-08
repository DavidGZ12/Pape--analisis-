\set ON_ERROR_STOP on
begin;
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}';
set local role authenticated;
do $$
declare
 d date:=(now() at time zone 'America/Mexico_City')::date;
 r jsonb; f jsonb; sid uuid; item uuid; pid uuid; n integer;
begin
 r:=public.rpc_commercial_analytics(d,d);
 f:=public.rpc_financial_summary(d,d);
 if (r->>'net_sales')::numeric is distinct from (f->>'net_sales')::numeric then
   raise exception 'Commercial revenue differs from financial report';
 end if;
 if (r->>'merchandise')::numeric+(r->>'services')::numeric<>(r->>'net_sales')::numeric then
   raise exception 'Merchandise/service split does not reconcile';
 end if;
 pid:=public.rpc_create_product('CI-ANALYTICS-1001','Analytics pencil',null,null,'pieza',0,15,0,gen_random_uuid());
 perform public.rpc_receive_purchase_packages('20000000-0000-0000-0000-000000000001',
   jsonb_build_array(jsonb_build_object('product_id',pid,'purchase_unit','Pieza','package_quantity','1100','units_per_purchase','1','package_cost','10')),
   'transfer',gen_random_uuid());
 if not exists(select 1 from public.cash_sessions where opened_by=auth.uid() and closed_at is null) then
   perform public.rpc_open_cash(0,gen_random_uuid());
 end if;
 for n in 1..1001 loop
   sid:=public.rpc_create_sale(jsonb_build_array(jsonb_build_object('product_id',pid,'quantity','1')),'transfer',gen_random_uuid());
 end loop;
 select id into item from public.sale_items where sale_id=sid;
 perform public.rpc_process_return(sid,jsonb_build_array(jsonb_build_object('sale_item_id',item,'quantity','0.5')),'Analytics partial return',gen_random_uuid());
 perform public.rpc_cancel_sale(sid,'Analytics remaining balance',gen_random_uuid());
 r:=public.rpc_commercial_analytics(d,d,'day','CI-ANALYTICS-1001','merchandise','transfer');
 if (r->>'gross_sales')::numeric<>15015 or (r->>'net_sales')::numeric<>15000
    or (r->>'refunds')::numeric<>7.5 or (r->>'cancellations')::numeric<>7.5
    or (r->>'transactions')::integer<>1001 or (r->>'gross_profit')::numeric<>5000
    or (r->'top_units'->0->>'units')::numeric<>1000 then
   raise exception 'Commercial report failed 1001-sale reconciliation: %',r;
 end if;
 r:=public.rpc_commercial_analytics(d,d,'day','CI-NONEXISTENT');
 if (r->>'net_sales')::numeric<>0 or r->>'average_ticket' is not null or jsonb_array_length(r->'series')<>0 then
   raise exception 'Empty report must not invent sales or ticket';
 end if;
 begin
   perform public.rpc_commercial_analytics(d,d,'invalid');
   raise exception 'Invalid grouping accepted';
 exception when invalid_parameter_value then null;
 end;
end $$;
reset role;
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000002"}';
set local role authenticated;
do $$ begin
 begin
  perform public.rpc_commercial_analytics(current_date,current_date);
  raise exception 'Seller obtained administrative analytics';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.rpc_commercial_analytics(date,date,text,text,text,text)','execute') then
   raise exception 'Anonymous analytics access granted';
 end if;
end $$;
rollback;
