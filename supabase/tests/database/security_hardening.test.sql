-- * Tests del endurecimiento tras la revisión de seguridad (pgTAP): cada camino directo por la API queda
-- * cerrado y lo que la app sí hace sigue funcionando.
begin;
select plan(31);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role, active) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'sh-uno@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Vecino Dos', 'sh-dos@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Arrendataria Dos', 'sh-tres@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'sh-admin@demo.invalid', 'admin', true),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Super Demo', 'sh-super@demo.invalid', 'superadmin', true),
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Conserjería Demo', 'sh-caseta@demo.invalid', 'concierge', true),
  ('00000000-0000-0000-0000-0000000000b9', 'test-condo', 'Vecino Sin Casa', 'sh-sincasa@demo.invalid', 'resident', true);
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'tenant'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b6', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'sh-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'sh-dos@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'sh-tres@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'sh-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'sh-super@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c7', 'sh-caseta@demo.invalid');

-- * Una solicitud de la casa 2, una común de la casa 1, una mascota de la casa 2 y otra perdida.
insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id, reporter_id) values
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', 'Filtración', 'otros', 'unit', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2'),
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Basurero', 'otros', 'common', null, '00000000-0000-0000-0000-0000000000b1');
insert into public.pets (id, community_id, unit_id, name, species, lost_at) values
  ('00000000-0000-0000-0000-0000000000f2', 'test-condo', '00000000-0000-0000-0000-0000000000a2', 'Toby', 'dog', null),
  ('00000000-0000-0000-0000-0000000000f3', 'test-condo', '00000000-0000-0000-0000-0000000000a2', 'Luna', 'cat', now());
insert into storage.objects (bucket_id, name, owner_id) values
  ('maintenance', 'test-condo/00000000-0000-0000-0000-0000000000e2/a.webp', '00000000-0000-0000-0000-0000000000c2'),
  ('maintenance', 'test-condo/00000000-0000-0000-0000-0000000000e1/b.webp', '00000000-0000-0000-0000-0000000000c1'),
  ('pets', 'test-condo/00000000-0000-0000-0000-0000000000f2/a.webp', '00000000-0000-0000-0000-0000000000c2'),
  ('pets', 'test-condo/00000000-0000-0000-0000-0000000000f3/b.webp', '00000000-0000-0000-0000-0000000000c2');

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub": "00000000-0000-0000-0000-0000000000' || p_user || '", "role": "authenticated", "aal": "aal1"}', true);
$$;

set local role authenticated;

-- * ---------- 1. Configuración: los interruptores solo por sus funciones ----------
select pg_temp.login('c5');
select throws_ok(
  $$update public.community_settings set enabled_toggles = '{}' where community_id = 'test-condo'$$,
  '42501', null, 'la administración no apaga interruptores editando la fila'
);
select lives_ok(
  $$update public.community_settings set visitor_retention_months = 24 where community_id = 'test-condo'$$,
  'pero sí cambia lo que la app le ofrece'
);
select throws_ok($$select public.set_toggle_enabled('loginTotp', true)$$, '42501', null, 'ni enciende el ingreso seguro');
select pg_temp.login('c6');
select lives_ok($$select public.set_toggle_enabled('loginTotp', true)$$, 'el super administrador sí, con su función');

-- * ---------- 2. update_my_contact() ya no existe ----------
select hasnt_function('public', 'update_my_contact', array['text'], 'la función antigua de contacto no existe');

-- * ---------- 3. El vínculo con la cuenta no se cambia a mano ----------
select pg_temp.login('c5');
select throws_ok(
  $$update public.people set auth_user_id = null where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'la administración no desvincula una cuenta'
);
select throws_ok(
  $$update public.people set auth_user_id = '00000000-0000-0000-0000-0000000000c5' where id = '00000000-0000-0000-0000-0000000000b2'$$,
  '42501', null, 'ni apunta una cuenta a otra persona'
);
select throws_ok(
  $$insert into public.people (community_id, full_name, email, auth_user_id)
    values ('test-condo', 'Con Cuenta', 'sh-nueva@demo.invalid', '00000000-0000-0000-0000-0000000000c5')$$,
  '42501', null, 'ni crea una persona con una cuenta ya vinculada'
);
select lives_ok(
  $$update public.people set full_name = 'Vecino Dos Editado', email = 'sh-dos-nuevo@demo.invalid'
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  'sí edita nombre y correo'
);
reset role;
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b2'), null,
  'y al cambiar el correo se corta el vínculo, como antes'
);
-- * El vínculo automático al crear la cuenta sigue funcionando (es el trigger de auth.users).
insert into public.people (id, community_id, full_name, email) values
  ('00000000-0000-0000-0000-0000000000b8', 'test-condo', 'Vecina Nueva', 'sh-nueva@demo.invalid');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c8', 'sh-nueva@demo.invalid');
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b8'),
  '00000000-0000-0000-0000-0000000000c8'::uuid,
  'la cuenta nueva se vincula sola por el correo'
);
set local role authenticated;

-- * ---------- 4. Viviendas del personal: solo el super administrador ----------
select pg_temp.login('c5');
select throws_ok(
  $$delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b6'$$,
  '42501', null, 'la administración no le quita la vivienda al super administrador'
);
select throws_ok(
  $$update public.unit_members set relation = 'other' where person_id = '00000000-0000-0000-0000-0000000000b6'$$,
  '42501', null, 'ni le cambia la relación'
);
select throws_ok(
  $$insert into public.unit_members (community_id, unit_id, person_id, relation)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b7', 'owner')$$,
  '42501', null, 'ni le da una vivienda a la conserjería'
);
select throws_ok(
  $$insert into public.unit_members (community_id, unit_id, person_id, relation)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b5', 'owner')$$,
  '42501', null, 'ni a sí misma'
);
select lives_ok(
  $$insert into public.unit_members (community_id, unit_id, person_id, relation)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b9', 'tenant')$$,
  'sí maneja las viviendas de los vecinos'
);
select pg_temp.login('c6');
select lives_ok(
  $$insert into public.unit_members (community_id, unit_id, person_id, relation)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b5', 'owner')$$,
  'el super administrador sí maneja las del personal'
);

-- * ---------- 5. Fotos: se ven si se ve su registro ----------
select pg_temp.login('c1');
select is(
  (select count(*)::int from storage.objects where name like 'test-condo/00000000-0000-0000-0000-0000000000e2/%'),
  0, 'la casa 1 no ve las fotos de una solicitud de la casa 2'
);
select is(
  (select count(*)::int from storage.objects where name like 'test-condo/00000000-0000-0000-0000-0000000000e1/%'),
  1, 'sí las de una solicitud común'
);
select is(
  (select count(*)::int from storage.objects where name like 'test-condo/00000000-0000-0000-0000-0000000000f2/%'),
  0, 'ni las de una mascota de otra casa'
);
select is(
  (select count(*)::int from storage.objects where name like 'test-condo/00000000-0000-0000-0000-0000000000f3/%'),
  1, 'salvo si está perdida'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values
    ('maintenance', 'test-condo/00000000-0000-0000-0000-0000000000e2/x.webp')$$,
  '42501', null, 'ni sube archivos a una solicitud que no ve'
);
select pg_temp.login('c3');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'pets' and name like 'test-condo/%'),
  2, 'la casa 2 ve las fotos de sus mascotas'
);
select pg_temp.login('c5');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'maintenance' and name like 'test-condo/%'),
  2, 'la gestión ve las fotos de todas las solicitudes'
);

-- * ---------- 11. Los titulares borran las fotos de su mascota, aunque las subiera otro ----------
set local storage.allow_delete_query = 'true';
select pg_temp.login('c3');
select lives_ok(
  $$delete from storage.objects where bucket_id = 'pets' and name = 'test-condo/00000000-0000-0000-0000-0000000000f2/a.webp'$$,
  'la arrendataria borra la foto que subió el propietario'
);
reset role;
select is(
  (select count(*)::int from storage.objects where name = 'test-condo/00000000-0000-0000-0000-0000000000f2/a.webp'),
  0, 'y la foto se borró'
);
set local role authenticated;

-- * ---------- 9. El PIN se valida con la fila del conserje bloqueada ----------
select ok(
  pg_get_functiondef('public.start_concierge_shift(uuid,text)'::regprocedure) ~* 'for update',
  'start_concierge_shift bloquea la fila del conserje'
);

-- * ---------- 10. La ruta de cada archivo queda atada a su registro ----------
select pg_temp.login('c1');
select throws_ok(
  $$insert into public.maintenance_photos (community_id, request_id, storage_path, thumb_path, width, height, kind)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1',
      'test-condo/00000000-0000-0000-0000-0000000000e1/y.webp',
      'test-condo/00000000-0000-0000-0000-0000000000e2/a.webp', 1, 1, 'report')$$,
  '23514', null, 'no se registra como propia la ruta de un archivo ajeno'
);
select throws_ok(
  $$insert into public.maintenance_photos (community_id, request_id, storage_path, width, height, kind)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1',
      'test-condo/00000000-0000-0000-0000-0000000000e1/../00000000-0000-0000-0000-0000000000e2/a.webp', 1, 1, 'report')$$,
  '23514', null, 'ni saliendo de su carpeta'
);
select lives_ok(
  $$insert into public.maintenance_photos (community_id, request_id, storage_path, thumb_path, width, height, kind)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1',
      'test-condo/00000000-0000-0000-0000-0000000000e1/y.webp',
      'test-condo/00000000-0000-0000-0000-0000000000e1/y.thumb.webp', 1, 1, 'report')$$,
  'sí registra los archivos de su carpeta'
);
reset role;
select ok(public.storage_path_ok('c/00000000-0000-0000-0000-0000000000e1/a.webp', 'c', '00000000-0000-0000-0000-0000000000e1'), 'una ruta bien formada es válida');

select * from finish();
rollback;
