\set ON_ERROR_STOP on
begin;
insert into public.categories(id,name)
values ('20000000-0000-4000-8000-000000000042','Catálogo POS 042');
insert into public.products(sku,name,category_id,unit,sale_price,stock,min_stock)
select 'POS042-'||lpad(n::text,4,'0'),'ZZ Ficticio POS '||lpad(n::text,4,'0'),
       '20000000-0000-4000-8000-000000000042','pieza',10,
       case when n=1050 then 20 when n in (1,1053,1055) then 2 else 0 end,0
from generate_series(1,1055) n;
insert into public.product_costs(product_id,average_cost)
select id,4 from public.products where sku in ('POS042-0001','POS042-1053','POS042-1054','POS042-1055');
insert into public.products(sku,name,unit,sale_price,stock,min_stock)
select 'WRITE534-'||engine,'AA Compatibilidad '||engine,'pieza',12,0,0
from unnest(array['chromium','firefox','webkit','stress']) engine;
insert into public.products(sku,name,unit,sale_price,stock,min_stock)
select 'RECOVER534-'||engine,'AA Recuperación '||engine,'pieza',10,2,0
from unnest(array['chromium','firefox','webkit']) engine;
commit;
