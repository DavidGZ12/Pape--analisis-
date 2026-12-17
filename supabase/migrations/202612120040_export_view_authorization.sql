begin;
-- Evaluate actor authorization once per statement. Source table RLS remains in force.
create or replace view public.export_purchase_lines with(security_invoker=true) as
select i.id,p.id purchase_id,p.created_at,p.payment_method,p.status,p.reference,
 i.product_id,i.quantity,i.unit_cost,i.line_total
from public.purchase_items i join public.purchase_orders p on p.id=i.purchase_id
where (select public.is_owner_or_admin()) and (select public.is_active_business_account());

create or replace view public.export_sale_lines with(security_invoker=true) as
select i.id,s.id sale_id,s.created_at,s.payment_method,s.status,i.product_id,i.service_id,
 i.description,i.quantity,i.unit_price,i.discount,i.line_total,
 case when i.product_id is not null or i.service_cost_known then i.unit_cost end unit_cost
from public.sale_items i join public.sales s on s.id=i.sale_id
where (select public.is_owner_or_admin()) and (select public.is_active_business_account());

create or replace view public.export_refund_lines with(security_invoker=true) as
select i.id,r.id return_id,s.id sale_id,r.created_at,s.payment_method,
 i.sale_item_id,i.quantity,i.refund_amount
from public.return_items i join public.returns r on r.id=i.return_id join public.sales s on s.id=r.sale_id
where (select public.is_owner_or_admin()) and (select public.is_active_business_account());

create or replace view public.export_cancellation_totals with(security_invoker=true) as
select s.id,s.cancelled_at created_at,s.payment_method,s.total original_total,
 coalesce(prior.amount,0) prior_refunds,greatest(s.total-coalesce(prior.amount,0),0) cancellation_amount
from public.sales s left join lateral (
 select sum(r.amount) amount from public.returns r where r.sale_id=s.id and r.created_at<=s.cancelled_at
) prior on true where s.status='cancelled' and s.cancelled_at is not null
 and (select public.is_owner_or_admin()) and (select public.is_active_business_account());
revoke all on public.export_purchase_lines,public.export_sale_lines,public.export_refund_lines,public.export_cancellation_totals from public,anon;
grant select on public.export_purchase_lines,public.export_sale_lines,public.export_refund_lines,public.export_cancellation_totals to authenticated;
commit;
