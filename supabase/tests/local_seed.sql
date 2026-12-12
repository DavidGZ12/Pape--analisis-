-- Fictitious fixtures for the isolated Supabase integration job only.
insert into public.categories(id,name)
values ('20000000-0000-4000-8000-000000000001','Pruebas CI')
on conflict (id) do nothing;

insert into public.suppliers(id,name)
values ('10000000-0000-4000-8000-000000000001','Proveedor ficticio CI')
on conflict (id) do nothing;

insert into public.products(id,sku,name,category_id,supplier_id,unit,sale_price,stock,min_stock)
values
 ('30000000-0000-4000-8000-000000000001','TEST-PENCIL','Lápiz ficticio CI','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','pieza',15,10,2),
 ('30000000-0000-4000-8000-000000000002','TEST-PURCHASE','Cuaderno ficticio CI','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','pieza',25,0,3)
on conflict (id) do nothing;

insert into public.product_costs(product_id,average_cost)
values
 ('30000000-0000-4000-8000-000000000001',10),
 ('30000000-0000-4000-8000-000000000002',0)
on conflict (product_id) do nothing;
