-- * Tests del espacio en la nube (pgTAP): fotos de solicitudes cerradas que vencen y el espacio usado.
begin;
select plan(14);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b9', 'test-condo', 'Super Demo', 'super@demo.invalid', 'superadmin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c9', 'super@demo.invalid');

select is(
  (select maintenance_photo_retention_months from public.community_settings where community_id = 'test-condo'),
  12, 'las fotos de solicitudes cerradas se guardan 12 meses por defecto'
);

-- * Tres solicitudes: cerrada hace 13 meses, cerrada hace 11 y abierta hace 2 años.
insert into public.maintenance_requests (id, community_id, title, category, scope, status, resolved_at) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Luminaria vieja', 'lighting', 'common', 'resolved', now() - interval '13 months'),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', 'Portón reciente', 'gates', 'common', 'discarded', now() - interval '11 months'),
  ('00000000-0000-0000-0000-0000000000e3', 'test-condo', 'Árbol abierto', 'gardens', 'common', 'open', null);
update public.maintenance_requests set resolved_at = now() - interval '13 months' where id = '00000000-0000-0000-0000-0000000000e1';
update public.maintenance_requests set resolved_at = now() - interval '11 months' where id = '00000000-0000-0000-0000-0000000000e2';
update public.maintenance_requests set created_at = now() - interval '24 months' where id = '00000000-0000-0000-0000-0000000000e3';
insert into public.maintenance_photos (id, community_id, request_id, storage_path, thumb_path, width, height, sort_order) values
  ('00000000-0000-0000-0000-0000000000f1', 'test-condo', '00000000-0000-0000-0000-0000000000e1', 'test-condo/00000000-0000-0000-0000-0000000000e1/f1.webp', 'test-condo/00000000-0000-0000-0000-0000000000e1/f1.thumb.webp', 10, 10, 0),
  ('00000000-0000-0000-0000-0000000000f2', 'test-condo', '00000000-0000-0000-0000-0000000000e2', 'test-condo/00000000-0000-0000-0000-0000000000e2/f2.webp', 'test-condo/00000000-0000-0000-0000-0000000000e2/f2.thumb.webp', 10, 10, 0),
  ('00000000-0000-0000-0000-0000000000f3', 'test-condo', '00000000-0000-0000-0000-0000000000e3', 'test-condo/00000000-0000-0000-0000-0000000000e3/f3.webp', null, 10, 10, 0);

select results_eq(
  $$select storage_path, thumb_path from public.expired_maintenance_photos()$$,
  $$values ('test-condo/00000000-0000-0000-0000-0000000000e1/f1.webp', 'test-condo/00000000-0000-0000-0000-0000000000e1/f1.thumb.webp')$$,
  'vence solo la foto de la solicitud cerrada hace más del plazo, con su miniatura'
);
select is(public.forget_maintenance_photos(array['00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2']::uuid[]),
  1, 'olvida solo las vencidas, aunque reciba otra'
);
select is((select count(*) from public.maintenance_photos where community_id = 'test-condo')::int, 2, 'las otras fotos se conservan');
select isnt((select photos_purged_at from public.maintenance_requests where id = '00000000-0000-0000-0000-0000000000e1'),
  null, 'la solicitud queda marcada con sus fotos borradas'
);
select is((select count(*) from public.maintenance_requests where community_id = 'test-condo')::int, 3, 'y las solicitudes se conservan');

-- * Con un plazo más largo, la de hace 11 meses tampoco vence.
update public.community_settings set maintenance_photo_retention_months = 24 where community_id = 'test-condo';
select is_empty($$select * from public.expired_maintenance_photos()$$, 'el plazo elegido se respeta');

-- * Archivos sin registro: solo los de un día o más (una subida en curso aún no guarda su registro).
insert into storage.objects (bucket_id, name, created_at) values
  ('maintenance', 'test-condo/00000000-0000-0000-0000-0000000000e2/f2.thumb.webp', now() - interval '2 days'),
  ('maintenance', 'test-condo/00000000-0000-0000-0000-0000000000e2/huerfana.webp', now() - interval '2 days'),
  ('wall', 'test-condo/p1/subiendo.webp', now());
select results_eq(
  $$select bucket_id, name from public.orphan_photo_files(1000) where name like 'test-condo/%'$$,
  $$values ('maintenance'::text, 'test-condo/00000000-0000-0000-0000-0000000000e2/huerfana.webp'::text)$$,
  'lista solo el archivo sin registro de hace más de un día (la miniatura tiene su registro)'
);

-- * Espacio usado: solo el super administrador.
insert into storage.objects (bucket_id, name, metadata) values
  ('wall', 'test-condo/p1/a.webp', '{"size": 1000}'),
  ('maintenance', 'test-condo/00000000-0000-0000-0000-0000000000e2/f2.webp', '{"size": 300}'),
  ('wall', 'otro-condo/p9/z.webp', '{"size": 99999}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok($$select * from public.expired_maintenance_photos()$$, '42501', null, 'un usuario no lista las fotos vencidas');
select throws_ok($$select * from public.orphan_photo_files()$$, '42501', null, 'un usuario no lista los archivos sin registro');
select throws_ok($$select public.forget_maintenance_photos(array[]::uuid[])$$, '42501', null, 'ni olvida fotos');
select is_empty($$select * from public.cloud_usage()$$, 'el comité no ve el espacio usado');

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}', true);
select results_eq(
  $$select wall_bytes, maintenance_bytes from public.cloud_usage()$$,
  $$values (1000::bigint, 300::bigint)$$,
  'el super administrador ve el peso de las fotos de su condominio'
);
select ok((select database_bytes from public.cloud_usage()) > 0, 'y el tamaño de la base');

select * from finish();
rollback;
