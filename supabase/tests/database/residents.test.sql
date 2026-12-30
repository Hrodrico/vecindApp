-- * Tests de la mantención de vecinos (pgTAP): perfiles protegidos, baja, cambio de correo y mudanza.
begin;
select plan(32);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-77', 'Casa 77'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-14', 'Casa 14'),
  ('00000000-0000-0000-0000-0000000000a3', 'test-condo', 'casa-20', 'Casa 20');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Super Demo', 'super@demo.invalid', 'superadmin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'tenant');
-- * El dueño de la casa arrendada y un hijo que se queda.
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Dueño Demo', 'dueno@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b8', 'test-condo', 'Hijo Demo', 'hijo@demo.invalid', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b7', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b8', 'other');
insert into public.parking_spots (community_id, id, label) values ('test-condo', '1', 'Estacionamiento 1');
insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '1', now() - interval '1 day', now() - interval '20 hours'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '1', now() + interval '1 day', now() + interval '26 hours'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b8', '1', now() + interval '2 days', now() + interval '50 hours');
insert into public.visitor_passes (community_id, unit_id, authorized_by, visit_on, first_name, last_name, rut) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', current_date + 1, 'Eva', 'Díaz', '22222222-2');
insert into public.parcels (community_id, unit_id, recipient_id, recipient_name, for_holders, courier) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Ana Demo', false, 'chilexpress'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', null, 'Otro Nombre', true, 'chilexpress'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b8', 'Hijo Demo', false, 'chilexpress');
insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'chilexpress', current_date);
insert into public.vehicles (id, community_id, unit_id, plate) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'BBCC12'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'AB1234');
insert into public.pets (id, community_id, unit_id, name, species) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat'),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Rocco', 'dog');
insert into public.pet_notices (community_id, pet_id, reason, closed_at, outcome) values
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'waste', now(), 'resolved');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'super@demo.invalid');

set local role authenticated;

-- * Como administración.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok(
  $$update public.people set role = 'committee' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'administración da un perfil de vecino (comité)'
);
select throws_ok(
  $$update public.people set role = 'superadmin' where id = '00000000-0000-0000-0000-0000000000b5'$$,
  '42501', null, 'pero no se sube a super administrador'
);
select throws_ok(
  $$update public.people set role = 'admin' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'ni da perfiles de personal'
);
select throws_ok(
  $$update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b6'$$,
  '42501', null, 'ni da de baja al super administrador'
);
select throws_ok(
  $$update public.people set phone = '+56 9 0000 0000' where id = '00000000-0000-0000-0000-0000000000b4'$$,
  '42501', null, 'ni toca la cuenta de conserjería'
);
select throws_ok(
  $$update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b5'$$,
  '42501', null, 'ni se da de baja a sí misma'
);

-- * El dueño se cambia y su casa sigue arrendada: lo del arrendatario no se mueve.
select public.move_person('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3');
select is(
  (select count(*) from public.pets where unit_id = '00000000-0000-0000-0000-0000000000a1')::int
    + (select count(*) from public.vehicles where unit_id = '00000000-0000-0000-0000-0000000000a1')::int,
  4,
  'el dueño de una casa arrendada no se lleva los vehículos ni las mascotas'
);
-- * Mudanza de la Casa 77 a la 14, pasando de arrendataria a propietaria: se lleva todo lo vigente.
select lives_ok(
  $$select public.move_person('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1',
    '00000000-0000-0000-0000-0000000000a2', 'owner',
    array['00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2']::uuid[], array['00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2']::uuid[])$$,
  'administración muda a una vecina'
);
select is(
  (select array[unit_id::text, relation::text] from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b1'),
  array['00000000-0000-0000-0000-0000000000a2', 'owner'],
  'queda en la nueva vivienda con su nueva relación'
);
select is(
  (select array_agg(plate order by plate) from public.vehicles where unit_id = '00000000-0000-0000-0000-0000000000a2'),
  array['AB1234', 'BBCC12'],
  'y se lleva sus vehículos'
);
select is(
  (select array_agg(p.name || ' ' || count_notices order by p.name) from (
    select pet.name, (select count(*) from public.pet_notices n where n.pet_id = pet.id) as count_notices
    from public.pets pet where pet.unit_id = '00000000-0000-0000-0000-0000000000a2'
  ) p),
  array['Michi 1', 'Rocco 0'],
  'y sus mascotas, con sus avisos anteriores'
);
select is(
  (select array[
    (select count(*) from public.parking_reservations where unit_id = '00000000-0000-0000-0000-0000000000a2' and starts_at > now()),
    (select count(*) from public.visitor_passes where unit_id = '00000000-0000-0000-0000-0000000000a2' and cancelled_at is null),
    (select count(*) from public.parcels where unit_id = '00000000-0000-0000-0000-0000000000a2'),
    (select count(*) from public.expected_parcels where unit_id = '00000000-0000-0000-0000-0000000000a2')
  ]::int[]),
  array[1, 1, 2, 1],
  'y su reserva futura, su visita autorizada y sus encomiendas'
);
select is(
  (select array[
    (select count(*) from public.parking_reservations where unit_id = '00000000-0000-0000-0000-0000000000a1'),
    (select count(*) from public.parcels where unit_id = '00000000-0000-0000-0000-0000000000a1')
  ]::int[]),
  array[2, 1],
  'el historial y lo de quien se queda siguen en la vivienda anterior'
);
select throws_ok(
  $$update public.pets set unit_id = '00000000-0000-0000-0000-0000000000a2'
    where id = '00000000-0000-0000-0000-0000000000e2'$$,
  '42501', null, 'la vivienda de una mascota no se edita directo'
);

-- * Cambiar el correo corta el vínculo con la cuenta anterior.
update public.people set email = 'ana.nueva@demo.invalid' where id = '00000000-0000-0000-0000-0000000000b1';
reset role;
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b1'),
  null,
  'con otro correo, la cuenta anterior deja de entrar'
);
set local role authenticated;

-- * Como vecina: no muda a nadie.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.move_person('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2',
    '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'una vecina no muda a nadie (ni siquiera con su cuenta anterior)'
);
select throws_ok(
  $$select public.move_belongings('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2',
    '00000000-0000-0000-0000-0000000000a1', '{}', '{}')$$,
  '42501', null, 'ni lo suyo'
);

-- * Se van del condominio. La vecina b1 vive en la Casa 14 (propietaria) con sus vehículos y mascotas.
select throws_ok(
  $$select public.retire_person('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  '42501', null, 'una vecina no da de baja a nadie'
);
reset role;
-- * Sin sesión, como la carga inicial: solo pone la marca de arrendada.
select set_config('request.jwt.claims', '', true);
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b9', 'test-condo', 'Arrendataria Demo', 'arrendataria@demo.invalid', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b9', 'tenant');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select throws_ok(
  $$select public.retire_person('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  '22023', null, 'con el dueño no sale lo del arrendatario que sigue en la casa'
);
select lives_ok(
  $$select public.retire_person('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000a2', array['00000000-0000-0000-0000-0000000000d1']::uuid[], array['00000000-0000-0000-0000-0000000000e1']::uuid[])$$,
  'la administración da de baja a la arrendataria con lo que se lleva'
);
select is(
  (select array[
    (select count(*) from public.vehicles where unit_id = '00000000-0000-0000-0000-0000000000a2'),
    (select count(*) from public.pets where unit_id = '00000000-0000-0000-0000-0000000000a2' and active),
    (select count(*) from public.pets where unit_id = '00000000-0000-0000-0000-0000000000a2' and not active)
  ]::int[]),
  array[1, 1, 1],
  'salen solo el vehículo y la mascota indicados'
);
select is(
  (select active from public.people where id = '00000000-0000-0000-0000-0000000000b9'), false,
  'y la persona, dada de baja'
);

-- * Casa arrendada: la marca sigue con la casa vacía y se quita solo si no vive un arrendatario.
select is(
  (select array_agg(rented order by code) from public.units where community_id = 'test-condo'),
  array[true, false, true],
  'las casas que dejó un arrendatario siguen arrendadas'
);
select lives_ok($$select public.set_unit_rented('00000000-0000-0000-0000-0000000000a2', false)$$, 'la administración quita la marca');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000bb', 'test-condo', 'Familiar Demo', 'familiar@demo.invalid', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000bb', 'other');
select public.set_unit_rented('00000000-0000-0000-0000-0000000000a2', true);
select is(
  (select active from public.people where id = '00000000-0000-0000-0000-0000000000bb'), false,
  'y a su familia la da de baja'
);
select is(
  (select count(*) from public.vehicles where unit_id = '00000000-0000-0000-0000-0000000000a2')::int
    + (select count(*) from public.pets where unit_id = '00000000-0000-0000-0000-0000000000a2' and active)::int,
  0,
  'al arrendarla salen los vehículos y las mascotas del dueño'
);
select ok(
  exists (select 1 from public.unit_members where unit_id = '00000000-0000-0000-0000-0000000000a2' and person_id = '00000000-0000-0000-0000-0000000000b1'),
  'pero el dueño sigue registrado'
);
insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a3', 'CCDD34');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000ba', 'test-condo', 'Nuevo Demo', 'nuevo@demo.invalid', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ba', 'tenant');
select is(
  (select array[(select count(*) from public.vehicles where unit_id = u.id)::text, u.rented::text]
   from public.units u where u.id = '00000000-0000-0000-0000-0000000000a3'),
  array['0', 'true'],
  'la llegada del primer arrendatario marca la casa y saca lo del dueño'
);
select throws_ok(
  $$select public.set_unit_rented('00000000-0000-0000-0000-0000000000a3', false)$$,
  '22023', null, 'con un arrendatario viviendo ahí, la marca no se quita'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.set_unit_rented('00000000-0000-0000-0000-0000000000a3', true)$$,
  '42501', null, 'una vecina no marca casas'
);

-- * Como super administrador: asigna perfiles de personal.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}', true);
select lives_ok(
  $$update public.people set role = 'concierge' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'el super administrador asigna perfiles de personal'
);
select throws_ok(
  $$update public.people set role = 'resident' where id = '00000000-0000-0000-0000-0000000000b6'$$,
  '42501', null, 'pero tampoco cambia el suyo'
);

select * from finish();
rollback;
