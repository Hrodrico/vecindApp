-- * Tests del registro de visitas y de conserjería sobre las reservas (pgTAP). Se revierte al final.
begin;
select plan(21);

-- * Datos ficticios: dos casas con una vecina cada una, conserjería y otro condominio.
insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro condominio');
insert into public.community_settings (community_id) values ('test-condo'), ('otro-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.parking_spots (community_id, id, label) values
  ('test-condo', '6', 'Estacionamiento 6'),
  ('test-condo', '7', 'Estacionamiento 7'),
  ('test-condo', '8', 'Estacionamiento 8');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'beto@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b9', 'otro-condo', 'Otra Conserjería', 'otra@demo.invalid', 'concierge');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'conserje@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c9', 'otra@demo.invalid');

-- * Reservas de Ana (Casa 1): una en curso en el 7 y una futura en el 8.
insert into public.parking_reservations (id, community_id, unit_id, person_id, spot_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '7',
   now() - interval '30 minutes', now() + interval '2 hours'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '8',
   now() + interval '3 hours', now() + interval '5 hours');

-- * Como conserjería.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);

select lives_ok(
  $$insert into public.visitor_entries (id, community_id, unit_id, kind, first_name, last_name, rut, plate, parking, spot_id, reservation_id)
    values ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Juan', 'Pérez', '12345678-5',
            'ABCD12', 'visitor_spot', '7', '00000000-0000-0000-0000-0000000000d1')$$,
  'conserjería registra una visita en el estacionamiento reservado por la vivienda'
);
select lives_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'contractor', 'María', 'Soto', '11111111-1', 'none')$$,
  'y una empresa que viene sin vehículo'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, plate, parking, spot_id, reservation_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'visit', 'Pedro', 'Rojas', '22222222-2', 'XYZ123', 'visitor_spot', '7',
            '00000000-0000-0000-0000-0000000000d1')$$,
  '42501',
  null,
  'no puede vincular la reserva de otra vivienda'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, plate, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Pedro', 'Rojas', '22.222.222-2', 'XYZ123', 'street')$$,
  '23514',
  null,
  'el RUT se guarda sin puntos'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Pedro', 'Rojas', '22222222-2', 'street')$$,
  '23514',
  null,
  'con vehículo, la patente es obligatoria'
);

-- * Salida: libera la reserva en curso en el mismo paso.
select is(public.register_visitor_exit('00000000-0000-0000-0000-0000000000e1'), true, 'al registrar la salida libera la reserva en curso');
select is(public.register_visitor_exit('00000000-0000-0000-0000-0000000000e1'), null, 'una salida ya registrada no se repite');
reset role;
select is(
  (select ends_at from public.parking_reservations where id = '00000000-0000-0000-0000-0000000000d1'),
  now(),
  'la reserva termina en el momento de la salida'
);
select is(
  (select cancelled_by from public.parking_reservations where id = '00000000-0000-0000-0000-0000000000d1'),
  '00000000-0000-0000-0000-0000000000b4'::uuid,
  'y queda registrado que la liberó conserjería'
);
set local role authenticated;

-- * Una visita llega sin reserva: conserjería registra su ocupación a nombre de la vivienda.
select lives_ok(
  $$insert into public.parking_reservations (id, community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('00000000-0000-0000-0000-0000000000d4', 'test-condo', '00000000-0000-0000-0000-0000000000a2',
            '00000000-0000-0000-0000-0000000000b4', '6', now(), now() + interval '8 hours')$$,
  'conserjería registra la ocupación de una visita sin reserva'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', '8',
            now() + interval '10 hours', now() + interval '11 hours')$$,
  '42501',
  null,
  'pero no a nombre de otra persona'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', '6',
            now() + interval '1 hour', now() + interval '2 hours')$$,
  '23P01',
  null,
  'ni encima de otra ocupación'
);

-- * Conserjería cancela la reserva futura de Ana (la visita no vendrá).
select is(public.cancel_parking_reservation('00000000-0000-0000-0000-0000000000d2'), true, 'conserjería cancela una reserva futura de un vecino');

-- * Como Ana: ve las visitas de su casa, no las de otra; no puede registrar ni marcar salidas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is(
  (select count(*) from public.unit_visitor_entries('00000000-0000-0000-0000-0000000000a1', now() - interval '1 year'))::int,
  1,
  'una vecina solo ve las visitas de su vivienda'
);
select is((select count(*) from public.unit_visitor_entries('00000000-0000-0000-0000-0000000000a2', now() - interval '1 year'))::int, 0, 'y no las de otra');
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Pedro', 'Rojas', '22222222-2', 'none')$$,
  '42501',
  null,
  'una vecina no puede registrar visitas'
);
select throws_ok(
  $$select public.register_visitor_exit('00000000-0000-0000-0000-0000000000e1')$$,
  '42501',
  null,
  'ni registrar salidas'
);

-- * Como Beto: no puede cancelar reservas de otra vivienda (eso sigue siendo solo del personal).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select set_config('test.beto_reservation', (public.reserve_parking_spot(
  '00000000-0000-0000-0000-0000000000a2', '7', date_trunc('hour', now()) + interval '6 hours',
  date_trunc('hour', now()) + interval '7 hours'
)).id::text, true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is(public.cancel_parking_reservation(current_setting('test.beto_reservation')::uuid), false, 'una vecina no cancela reservas de otra vivienda');

-- * Conserjería de otro condominio no ve ni cancela nada de este.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}', true);
select is((select count(*) from public.visitor_entries)::int, 0, 'conserjería de otro condominio no ve estas visitas');
select is(public.cancel_parking_reservation(current_setting('test.beto_reservation')::uuid), false, 'ni cancela sus reservas');

-- * Historial con plazo: las visitas de hace más de 12 meses se borran.
reset role;
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking, entered_at, exited_at)
values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Antigua', 'Visita', '33333333-3', 'none',
        now() - interval '19 months', now() - interval '19 months' + interval '1 hour');
select is(public.purge_old_visitor_entries(), 1, 'borra las visitas más antiguas que el plazo');

select * from finish();
rollback;
