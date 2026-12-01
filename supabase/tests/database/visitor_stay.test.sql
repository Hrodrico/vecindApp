-- * Tests del plazo de las visitas y de los servicios fuera del límite de reservas (pgTAP). Se revierte al final.
begin;
select plan(13);

-- * Datos ficticios: una casa con su vecina, conserjería y tres estacionamientos de visitas.
insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.parking_spots (community_id, id, label) values
  ('test-condo', '6', 'Estacionamiento 6'),
  ('test-condo', '7', 'Estacionamiento 7'),
  ('test-condo', '8', 'Estacionamiento 8');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', 'concierge');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'conserje@demo.invalid');

/**
 * * Una visita que entró hace 9 horas al 7 y cuyo plazo venció hace una hora (sin salida), y la
 * * reserva de otra vivienda en ese estacionamiento que empieza en 3 horas.
 */
insert into public.parking_reservations (id, community_id, unit_id, person_id, spot_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', '7',
   now() - interval '9 hours', now() - interval '1 hour'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '7',
   now() + interval '3 hours', now() + interval '4 hours');
insert into public.visitor_entries (id, community_id, unit_id, kind, first_name, last_name, rut, plate, parking, spot_id, reservation_id, entered_at)
values ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Juan', 'Pérez', '12345678-5',
        'ABCD12', 'visitor_spot', '7', '00000000-0000-0000-0000-0000000000d1', now() - interval '9 hours');

-- * Como la vecina: el estacionamiento sigue ocupado aunque el plazo venció.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is(
  (select count(*) from public.parking_busy_slots(now()) where spot_id = '7' and starts_at <= now() and ends_at > now())::int,
  1,
  'una visita pasada de plazo sigue ocupando su estacionamiento'
);
select throws_ok(
  $$select public.extend_visitor_stay('00000000-0000-0000-0000-0000000000e1', now() + interval '1 hour')$$,
  '42501',
  null,
  'una vecina no puede extender el plazo'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, counts_toward_limit)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '8',
            now() + interval '5 hours', now() + interval '6 hours', false)$$,
  '42501',
  null,
  'ni sacar sus reservas del límite'
);

-- * Como conserjería.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select is(
  public.extend_visitor_stay('00000000-0000-0000-0000-0000000000e1', now() + interval '2 hours', ' Mayordoma autoriza 2 h más '),
  true,
  'conserjería extiende el plazo'
);
select is(
  (select ends_at from public.parking_reservations where id = '00000000-0000-0000-0000-0000000000d1'),
  now() + interval '2 hours',
  'la reserva que ocupa termina en el nuevo plazo'
);
select is(
  (select notes from public.visitor_entries where id = '00000000-0000-0000-0000-0000000000e1'),
  'Mayordoma autoriza 2 h más',
  'y la nota queda en la visita'
);
select is(
  (select count(*) from public.parking_busy_slots(now()) where spot_id = '7' and starts_at <= now())::int,
  1,
  'ya en plazo, el estacionamiento se informa una sola vez'
);
select throws_ok(
  $$select public.extend_visitor_stay('00000000-0000-0000-0000-0000000000e1', now() + interval '4 hours')$$,
  '23P01',
  null,
  'no se extiende encima de la reserva siguiente'
);
select throws_ok(
  $$select public.extend_visitor_stay('00000000-0000-0000-0000-0000000000e1', now() - interval '1 minute')$$,
  '22023',
  null,
  'ni hacia atrás'
);
select is(
  public.extend_visitor_stay('00000000-0000-0000-0000-0000000000e1', now() + interval '3 hours', 'Segunda nota'),
  true,
  'se puede extender de nuevo'
);
select is(
  (select notes from public.visitor_entries where id = '00000000-0000-0000-0000-0000000000e1'),
  E'Mayordoma autoriza 2 h más\nSegunda nota',
  'y las notas se acumulan'
);

-- * Un servicio sin reserva: su ocupación no cuenta para el límite de la vivienda.
select lives_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, counts_toward_limit)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', '6',
            now(), now() + interval '8 hours', false)$$,
  'conserjería registra la ocupación de un servicio fuera del límite'
);

-- * Tras la salida, ya no se informa ocupado.
select public.register_visitor_exit('00000000-0000-0000-0000-0000000000e1');
select is(
  public.extend_visitor_stay('00000000-0000-0000-0000-0000000000e1', now() + interval '1 hour'),
  false,
  'no se extiende el plazo de una visita que ya salió'
);

select * from finish();
rollback;
