-- * Tests de la segunda parte de la revisión de seguridad (pgTAP): visitas, quién reportó una solicitud y las
-- * reglas de las reservas. Cada camino directo por la API queda cerrado y lo que la app hace sigue funcionando.
begin;
select plan(37);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role, active) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'sa-uno@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Vecino Dos', 'sa-dos@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Arrendataria Nueva', 'sa-tres@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'sa-admin@demo.invalid', 'admin', true),
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Conserjería Demo', 'sa-caseta@demo.invalid', 'concierge', true);
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'tenant'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'tenant');
-- * La vecina uno vive hace dos meses; la arrendataria llegó hace 5 días. El trigger de auditoría no deja cambiar
-- * created_at (en la app es la fecha real de llegada): se apaga solo para fijar estas fechas.
set local session_replication_role = replica;
update public.unit_members set created_at = now() - interval '60 days' where person_id = '00000000-0000-0000-0000-0000000000b1';
update public.unit_members set created_at = now() - interval '5 days' where person_id = '00000000-0000-0000-0000-0000000000b3';
set local session_replication_role = origin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'sa-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'sa-dos@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'sa-tres@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'sa-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c7', 'sa-caseta@demo.invalid');

insert into public.parking_spots (community_id, id, label, accessible) values
  ('test-condo', '1', 'Estacionamiento 1', false),
  ('test-condo', '2', 'Estacionamiento 2', true);

-- * Visitas de cada casa: una reciente, una de hace 40 días y una de antes de que llegara la arrendataria.
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, phone, parking, notes, entered_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Pedro', 'Rojas', '11111111-1', '912345678', 'none', 'Nota de la caseta', now() - interval '2 days'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Pedro', 'Rojas', '11111111-1', null, 'none', null, now() - interval '40 days'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'visit', 'Lucía', 'Gómez', '22222222-2', null, 'none', null, now() - interval '2 days'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'visit', 'Visita', 'Anterior', '33333333-3', null, 'none', null, now() - interval '10 days');

-- * Una solicitud común que reportó la vecina uno.
insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id, reporter_id) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Basurero roto', 'otros', 'common', null, '00000000-0000-0000-0000-0000000000b1');

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub": "00000000-0000-0000-0000-0000000000' || p_user || '", "role": "authenticated", "aal": "aal1"}', true);
$$;
-- * Una hora en punto desde ahora: las reservas van en bloques de 60 minutos.
create function pg_temp.h(n numeric) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(mins => (n * 60)::int)
$$;

set local role authenticated;

-- * ---------- 6. Visitas: la vivienda solo por unit_visitor_entries() ----------
select pg_temp.login('c1');
select is((select count(*) from public.visitor_entries)::int, 0, 'la vivienda ya no lee la tabla de visitas');
select is(
  (select count(*) from public.unit_visitor_entries('00000000-0000-0000-0000-0000000000a1', now() - interval '1 year'))::int,
  1, 've sus visitas de los últimos 30 días, aunque pida más'
);
select is(
  (select count(*) from public.unit_visitor_entries('00000000-0000-0000-0000-0000000000a2', now() - interval '1 year'))::int,
  0, 'y nada de otra vivienda'
);
select is(
  (select count(*) from information_schema.parameters
   where specific_schema = 'public' and specific_name like 'unit_visitor_entries%' and parameter_mode = 'OUT'
     and parameter_name in ('rut', 'foreign_id', 'phone', 'notes'))::int,
  0, 'ni entrega RUT, documento, teléfono ni notas'
);
select pg_temp.login('c3');
select is(
  (select count(*) from public.unit_visitor_entries('00000000-0000-0000-0000-0000000000a2', now() - interval '1 year'))::int,
  1, 'la arrendataria no ve las visitas de antes de que llegara'
);
select pg_temp.login('c7');
select is((select count(*) from public.visitor_entries)::int, 4, 'conserjería sigue viendo todas las visitas');
select is((select count(*) from public.visitor_entries where rut is not null)::int, 4, 'con su RUT');

-- * ---------- 7. Quién reportó una solicitud ----------
select pg_temp.login('c1');
select lives_ok(
  $$insert into public.maintenance_comments (community_id, request_id, body)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'Sigue roto')$$,
  'quien la reportó pregunta'
);
select lives_ok(
  $$insert into public.maintenance_photos (community_id, request_id, storage_path, width, height, sort_order, kind)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'test-condo/00000000-0000-0000-0000-0000000000e1/a.webp', 10, 10, 0, 'report')$$,
  'y agrega fotos del problema'
);
select results_eq(
  $$select reporter_id from public.maintenance_viewer_info(array['00000000-0000-0000-0000-0000000000e1'::uuid])$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'quien la reportó sabe que es suya'
);

select pg_temp.login('c2');
select lives_ok(
  $$insert into public.maintenance_supports (community_id, request_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b2')$$,
  'otro vecino la apoya'
);
select pg_temp.login('c3');
insert into public.maintenance_supports (community_id, request_id, person_id)
  values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b3');

select pg_temp.login('c2');
select is((select count(*) from public.maintenance_requests)::int, 1, 'el resto del condominio ve la solicitud común');
select throws_ok($$select reporter_id from public.maintenance_requests$$, '42501', null, 'pero no el id de quien la reportó');
select throws_ok($$select created_by from public.maintenance_requests$$, '42501', null, 'ni quién la creó');
select throws_ok($$select created_by from public.maintenance_photos$$, '42501', null, 'ni quién subió las fotos');
select throws_ok($$select author_id from public.maintenance_comments$$, '42501', null, 'ni quién escribió cada pregunta');
select throws_ok($$select author_id from public.maintenance_updates$$, '42501', null, 'ni quién anotó el historial');
select results_eq(
  $$select reporter_id, support_count, supported_by_me
    from public.maintenance_viewer_info(array['00000000-0000-0000-0000-0000000000e1'::uuid])$$,
  $$values (null::uuid, 2, true)$$,
  'sabe cuántos la apoyan y si la apoya él, sin saber quién la reportó'
);
select is((select count(*) from public.maintenance_supports)::int, 1, 'de los apoyos ve solo el suyo');
select results_eq(
  $$select author_id, by_reporter from public.maintenance_comment_authors('00000000-0000-0000-0000-0000000000e1')$$,
  $$values (null::uuid, true)$$,
  'de cada pregunta sabe si la escribió quien la reportó, no quién es'
);
select is((select count(*) from public.maintenance_comments)::int, 1, 'y la pregunta la lee igual');

select pg_temp.login('c5');
select results_eq(
  $$select reporter_id, support_count from public.maintenance_viewer_info(array['00000000-0000-0000-0000-0000000000e1'::uuid])$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid, 2)$$,
  'la gestión sí sabe quién la reportó'
);
select results_eq(
  $$select author_id from public.maintenance_comment_authors('00000000-0000-0000-0000-0000000000e1')$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'y quién escribió cada pregunta'
);
select is((select count(*) from public.maintenance_supports)::int, 2, 'y ve todos los apoyos');

-- * ---------- 8. Reservas: solo con reserve_parking_spot() y sus reglas ----------
select pg_temp.login('c1');
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '1',
            now() + interval '1 hour', now() + interval '90 days')$$,
  '42501', null, 'un vecino ya no inserta reservas directo'
);
select throws_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '1', pg_temp.h(1), pg_temp.h(10))$$,
  '23514', null, 'no reserva más horas que el máximo'
);
select throws_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '1', pg_temp.h(1.5), pg_temp.h(3))$$,
  '23514', null, 'ni fuera de los bloques'
);
select throws_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '1', pg_temp.h(30), pg_temp.h(31))$$,
  '23514', null, 'ni con más anticipación que la permitida'
);
select throws_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '1', pg_temp.h(-3), pg_temp.h(-1))$$,
  '23514', null, 'ni en el pasado'
);
select throws_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '2', pg_temp.h(1), pg_temp.h(2))$$,
  '23514', null, 'ni el de discapacidad sin aceptar mover el vehículo'
);
select throws_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a2', '1', pg_temp.h(1), pg_temp.h(2))$$,
  '42501', null, 'ni para otra vivienda'
);
select lives_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '2', pg_temp.h(1), pg_temp.h(2), true)$$,
  'reserva el de discapacidad aceptando moverlo'
);
select lives_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '1', pg_temp.h(1), pg_temp.h(2))$$,
  'reserva dentro de las reglas'
);
select is(
  (select person_id from public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '1', pg_temp.h(2), pg_temp.h(3))),
  '00000000-0000-0000-0000-0000000000b1'::uuid,
  'la reserva queda a nombre de quien reserva'
);
select throws_ok(
  $$select public.reserve_parking_spot('00000000-0000-0000-0000-0000000000a1', '1', pg_temp.h(3), pg_temp.h(4))$$,
  '23514', null, 'y no pasa el máximo de reservas vigentes de la vivienda'
);
select pg_temp.login('c7');
select lives_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b7', '1',
            pg_temp.h(5), pg_temp.h(13))$$,
  'conserjería sigue registrando la ocupación de una visita'
);

reset role;
select throws_ok(
  $$update public.community_settings set parking_slot_minutes = 45 where community_id = 'test-condo'$$,
  '23514', null, 'los bloques son de 15, 30 o 60 minutos'
);

select * from finish();
rollback;
