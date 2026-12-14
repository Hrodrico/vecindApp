-- * Tests del esquema (pgTAP): privacidad, permisos, choques de reservas, correos habilitados e historial.
-- * Correr con: supabase test db. Todo ocurre en una transacción que se revierte al final.
begin;
select plan(31);

-- * Datos ficticios: un condominio, dos casas, un vecino por casa, una integrante del comité y conserjería.
insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro condominio');
insert into public.community_settings (community_id) values ('test-condo'), ('otro-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2'),
  ('00000000-0000-0000-0000-0000000000a9', 'otro-condo', 'casa-1', 'Casa 1');
insert into public.parking_spots (community_id, id, label) values
  ('test-condo', '3', 'Estacionamiento 3'),
  ('test-condo', '7', 'Estacionamiento 7'),
  ('test-condo', '8', 'Estacionamiento 8');
insert into public.parking_spots (community_id, id, label, active, inactive_note) values
  ('test-condo', '9', 'Estacionamiento 9', false, 'En mantención');
insert into public.people (id, community_id, full_name, email, rut, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', '1-9', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'beto@demo.invalid', '2-7', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Carla Demo', 'carla@demo.invalid', '3-5', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', null, 'concierge'),
  ('00000000-0000-0000-0000-0000000000b9', 'otro-condo', 'Otra Persona', 'otra@demo.invalid', null, 'admin');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
update public.community_settings set enabled_toggles = array_append(enabled_toggles, 'committeeModules');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'tenant'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner');

-- * Crear las cuentas dispara el vínculo automático con people (trigger en auth.users).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'conserje@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c9', 'otra@demo.invalid');

select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b1'),
  '00000000-0000-0000-0000-0000000000c1'::uuid,
  'al crear la cuenta queda vinculada a la persona con ese correo'
);

-- * Correos habilitados (Auth Hook).
select ok(
  public.hook_before_user_created('{"user": {"email": "desconocido@demo.invalid"}}') ? 'error',
  'rechaza crear una cuenta con un correo que no está en people'
);
select is(
  public.hook_before_user_created('{"user": {"email": "ANA@demo.invalid"}}'),
  '{}'::jsonb,
  'acepta un correo habilitado, sin importar mayúsculas'
);

-- * Como Ana (vecina de la Casa 1).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);

select is((select count(*) from public.people)::int, 1, 'una vecina solo ve sus propios datos personales');
select is((select count(*) from public.units)::int, 2, 've las viviendas de su condominio y no las de otro');

select lives_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '7',
            now() + interval '1 hour', now() + interval '3 hours')$$,
  'reserva para su propia vivienda'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', '8',
            now() + interval '1 hour', now() + interval '2 hours')$$,
  '42501',
  null,
  'no puede reservar a nombre de otra vivienda'
);
select throws_ok(
  $$select public.set_toggle_enabled('parking', false)$$,
  '42501',
  null,
  'una vecina no puede apagar módulos'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '99',
            now() + interval '1 hour', now() + interval '2 hours')$$,
  '42501',
  null,
  'una vecina no puede reservar un estacionamiento que no existe'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '9',
            now() + interval '1 hour', now() + interval '2 hours')$$,
  '42501',
  null,
  'no se puede reservar un estacionamiento en mantención'
);
-- * El RLS no lanza error al editar sin permiso: simplemente no cambia ninguna fila.
update public.parking_spots set active = false where id = '7';
select is(
  (select active from public.parking_spots where id = '7'),
  true,
  'una vecina no puede poner un estacionamiento en mantención'
);

-- * Como Beto (Casa 2): no puede chocar con la reserva de Ana.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);

select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', '7',
            now() + interval '2 hours', now() + interval '4 hours')$$,
  '23P01',
  null,
  'dos reservas del mismo estacionamiento no pueden cruzarse'
);
select lives_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', '7',
            now() + interval '3 hours', now() + interval '5 hours')$$,
  'una reserva puede empezar justo cuando termina otra'
);

select is((select count(*) from public.parking_reservations)::int, 1, 'un vecino solo ve las reservas de su vivienda');
select is((select count(*) from public.audit_log)::int, 0, 'un vecino no puede leer la auditoría');
select is((select count(*) from public.parking_busy_slots(now()))::int, 2, 'pero sabe qué horarios están ocupados');
-- * Ana no puede cancelar la de Beto.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
reset role;
select set_config('test.beto_reservation', (
  select id::text from public.parking_reservations
  where unit_id = '00000000-0000-0000-0000-0000000000a2' and starts_at > now() + interval '150 minutes' limit 1
), true);
set local role authenticated;
select is(
  public.cancel_parking_reservation(current_setting('test.beto_reservation')::uuid),
  false,
  'no puede cancelar una reserva de otra vivienda'
);

-- * Como Carla (comité): apaga módulos, pero no ve datos personales de otros ni todas las reservas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select lives_ok($$select public.set_toggle_enabled('parking', false)$$, 'el comité puede apagar un módulo');
select is(
  (select disabled_toggles from public.community_settings),
  '{parking}'::text[],
  'el módulo apagado queda guardado'
);
select is((select count(*) from public.people)::int, 1, 'el comité no ve los datos personales de los vecinos');

-- * Como conserjería: ve a todas las personas y todas las reservas de su condominio.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select is((select count(*) from public.people)::int, 4, 'conserjería ve a las personas de su condominio, no las de otro');
select ok((select count(*) from public.parking_reservations) >= 2, 'conserjería ve las reservas de todas las viviendas');

-- * Auditoría: quién reservó, quién canceló y cada cambio en audit_log.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is(
  public.cancel_parking_reservation((select id from public.parking_reservations where spot_id = '7' and unit_id = '00000000-0000-0000-0000-0000000000a1')),
  true,
  'una vecina cancela su propia reserva'
);
reset role;
select is(
  (select created_by from public.parking_reservations where spot_id = '7' and unit_id = '00000000-0000-0000-0000-0000000000a1'),
  '00000000-0000-0000-0000-0000000000b1'::uuid,
  'la reserva registra quién la creó'
);
select is(
  (select cancelled_by from public.parking_reservations where spot_id = '7' and unit_id = '00000000-0000-0000-0000-0000000000a1'),
  '00000000-0000-0000-0000-0000000000b1'::uuid,
  'y quién la canceló'
);
select is(
  (select array_agg(action order by id) from public.audit_log
   where table_name = 'parking_reservations' and actor_person_id = '00000000-0000-0000-0000-0000000000b1'),
  '{INSERT,UPDATE}'::text[],
  'la auditoría guarda la reserva y su cancelación con su autora'
);
select is(
  (select count(*) from public.audit_log where table_name = 'parking_spots' and action = 'UPDATE')::int,
  0,
  'un intento sin permiso que no cambió nada no ensucia la auditoría'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '99', now() + interval '1 day', now() + interval '1 day 1 hour')$$,
  '23503',
  null,
  'sin RLS, la clave foránea igual impide reservar un estacionamiento que no existe'
);

-- * Historial con plazo: lo vencido se resume por mes y se borra.
insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', null, '3', now() - interval '2 years', now() - interval '2 years' + interval '90 minutes', now() - interval '2 years');
select is(public.purge_old_parking_reservations(), 1, 'borra la reserva más antigua que el plazo');
select is(
  (select reservations from public.parking_usage_monthly where unit_id = '00000000-0000-0000-0000-0000000000a1'),
  1,
  'y la deja resumida para el dashboard'
);
select is(
  (select count(*) from public.audit_log where table_name = 'parking_reservations' and action = 'DELETE')::int,
  0,
  'el borrado por plazo no se registra en la auditoría'
);

select * from finish();
rollback;
