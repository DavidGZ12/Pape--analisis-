insert into auth.users(id,raw_user_meta_data)
values('00000000-0000-0000-0000-000000000009','{"name":"Legacy cost fixture"}');
insert into public.profiles(id,display_name,role)
values('00000000-0000-0000-0000-000000000009','Legacy cost fixture','seller');
insert into public.products(id,sku,name,unit,cost,sale_price,stock,min_stock)
values('30000000-0000-0000-0000-000000000009','LEGACY-COST','Historical cost fixture','pieza',123.4567,200,5,1);
