-- * Tests del dueño de una casa arrendada (pgTAP): ve lo de toda la comunidad, nada de la casa, y no cambia nada; al
-- * volver a vivir ahí lo recupera. Quien además vive en otra casa, y el comité, siguen como siempre.
begin;
select plan(64);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2'),
  ('00000000-0000-0000-0000-0000000000a3', 'test-condo', 'casa-3', 'Casa 3');
insert into public.people (id, community_id, full_name, email, role, rut) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Dueña Demo', 'ao-duena@demo.invalid', 'resident', '11111111-1'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Cónyuge Demo', 'ao-conyuge@demo.invalid', 'resident', null),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Arrendatario Demo', 'ao-arrendatario@demo.invalid', 'resident', '22222222-2'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Dueño Con Dos', 'ao-dos@demo.invalid', 'resident', null),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'ao-admin@demo.invalid', 'admin', null),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Comité Demo', 'ao-comite@demo.invalid', 'committee', null);
-- * La dueña y su cónyuge viven en la 1; otro dueño tiene la 3 y vive en la 2; del comité, solo la 3.
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'owner_spouse'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b4', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b4', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b6', 'owner_spouse');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ao-duena@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'ao-conyuge@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'ao-arrendatario@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'ao-dos@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'ao-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'ao-comite@demo.invalid');
insert into public.parking_spots (community_id, id, label) values ('test-condo', '1', 'Estacionamiento 1');
insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '1', now() + interval '1 day', now() + interval '26 hours');
insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'chilexpress', current_date);

create function pg_temp.act_as(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;
create function pg_temp.received(p_person text, p_kind text) returns integer language sql security definer as $$
  select count(*)::integer from public.notifications
  where person_id = ('00000000-0000-0000-0000-0000000000b' || p_person)::uuid and kind = p_kind;
$$;
create function pg_temp.comment() returns void language sql as $$
  insert into public.wall_comments (community_id, post_id, body)
  values ('test-condo', '00000000-0000-0000-0000-0000000000f1', 'Hola');
$$;

-- * El autor sale de la sesión.
select pg_temp.act_as('5');
insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Portón', 'porton', 'common', null),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', 'Gotera', 'agua', 'unit', '00000000-0000-0000-0000-0000000000a1');
insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id) values
  ('00000000-0000-0000-0000-0000000000e3', 'test-condo', 'Reja', 'porton', 'common', null);
insert into public.wall_posts (id, community_id, title, published_at) values
  ('00000000-0000-0000-0000-0000000000f1', 'test-condo', 'Asamblea', now());

-- * La reja la reportó la dueña.
set local session_replication_role = replica;
update public.maintenance_requests set reporter_id = '00000000-0000-0000-0000-0000000000b1' where id = '00000000-0000-0000-0000-0000000000e3';
set local session_replication_role = origin;

set local role authenticated;

-- * Mientras vive ahí, todo es suyo.
select pg_temp.act_as('1');
select ok(public.is_unit_holder('00000000-0000-0000-0000-0000000000a1'), 'la dueña que vive en su casa es titular');
select is((select count(*)::int from public.parking_reservations), 1, 'y ve su reserva');

-- * La arriendan.
select pg_temp.act_as('5');
select lives_ok($$select public.set_unit_rented('00000000-0000-0000-0000-0000000000a1', true)$$, 'la administración la marca como arrendada');
select lives_ok($$select public.set_unit_rented('00000000-0000-0000-0000-0000000000a3', true)$$, 'y la casa 3 también');
select isnt((select cancelled_at from public.parking_reservations), null, 'se cancelan las reservas futuras de la dueña');
select is((select count(*)::int from public.expected_parcels), 0, 'y se borran las encomiendas que esperaba');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'tenant');
insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'BBCC12');
insert into public.pets (id, community_id, unit_id, name, species) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat');

-- * La dueña y su cónyuge: nada de la casa.
select pg_temp.act_as('2');
select ok(not public.is_unit_member('00000000-0000-0000-0000-0000000000a1'), 'el cónyuge de la dueña tampoco vive ahí');
select is(public.current_unit_ids(), '{}'::uuid[], 'ni tiene otra casa');
select pg_temp.act_as('1');
select is((select count(*)::int from public.vehicles), 0, 'la dueña no ve las patentes');
select is((select count(*)::int from public.pets), 0, 'ni las mascotas');
select is((select count(*)::int from public.maintenance_requests where unit_id is not null), 0, 'ni las solicitudes de la casa');
select is((select count(*)::int from public.parking_reservations), 0, 'ni las reservas');
select is((select count(*)::int from public.unit_household('00000000-0000-0000-0000-0000000000a1')), 0, 'ni quiénes viven ahí');
select throws_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'DDFF34')$$,
  '42501', null, 'no agrega patentes'
);
select is_empty(
  $$update public.pets set active = false where id = '00000000-0000-0000-0000-0000000000d1' returning id$$,
  'no da de baja mascotas'
);
select throws_ok(
  $$select public.reserve_parking_spots('00000000-0000-0000-0000-0000000000a1', '{1}', now() + interval '2 days', now() + interval '50 hours')$$,
  '42501', null, 'no reserva estacionamientos'
);
select throws_ok(
  $$select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a1', 'Ana', 'Pérez', '12345678-5', '', 'family', '{}')$$,
  '42501', null, 'no pide visitas frecuentes'
);
select throws_ok(
  $$select public.create_visitor_pass('00000000-0000-0000-0000-0000000000a1', current_date, 'Ana', 'Pérez', '12345678-5', null, null, false)$$,
  '42501', null, 'no autoriza visitas'
);
select throws_ok(
  $$insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'chilexpress', current_date)$$,
  '42501', null, 'no anuncia encomiendas'
);
select throws_ok($$select public.report_pet('loose', 'dog', 'Plaza')$$, '42501', null, 'no avisa de mascotas sueltas');
select throws_ok(
  $$select * from public.issue_residence_certificate('00000000-0000-0000-0000-0000000000a1', '{00000000-0000-0000-0000-0000000000b1}', 'Beca')$$,
  null, null, 'no emite certificados de residencia'
);
select throws_ok(
  $$insert into public.maintenance_requests (community_id, title, category, scope) values ('test-condo', 'Luz', 'luz', 'common')$$,
  '42501', null, 'no crea solicitudes, ni de lo común'
);
select throws_ok(
  $$insert into public.maintenance_supports (community_id, request_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'ni las apoya'
);

select throws_ok(
  $$insert into public.maintenance_photos (community_id, request_id, storage_path, width, height)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e3', 'test-condo/00000000-0000-0000-0000-0000000000e3/f.webp', 10, 10)$$,
  '42501', null, 'ni agrega fotos a las que tenía'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('maintenance', 'test-condo/00000000-0000-0000-0000-0000000000e3/f.webp', '00000000-0000-0000-0000-0000000000c1')$$,
  '42501', null, 'ni sube el archivo'
);

-- * Lo de la comunidad lo lee, sin participar.
select is((select count(*)::int from public.wall_posts), 1, 'lee el muro');
select throws_ok($$select pg_temp.comment()$$, '42501', 'Tu casa está arrendada: puedes informarte, pero no participar.', 'pero no comenta');
select throws_ok(
  $$insert into public.wall_likes (community_id, post_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'ni da me gusta'
);
select isnt(public.current_person_id(), null, 'conserva su cuenta');

-- * El arrendatario tiene todo lo de la casa, y en su certificado no aparece la dueña.
select pg_temp.act_as('3');
select ok(public.is_unit_holder('00000000-0000-0000-0000-0000000000a1'), 'el arrendatario es el titular');
select is((select count(*)::int from public.vehicles), 1, 've la patente');
select results_eq(
  $$select full_name from public.unit_household('00000000-0000-0000-0000-0000000000a1')$$, $$values ('Arrendatario Demo')$$,
  'y en la casa vive solo él'
);
select lives_ok($$select pg_temp.comment()$$, 'comenta en el muro');

-- * A quién le llega lo de la casa.
select pg_temp.act_as('5');
select public.send_pet_notice('00000000-0000-0000-0000-0000000000d1', 'loose');
select is(array[pg_temp.received('1', 'pet-notice'), pg_temp.received('2', 'pet-notice'), pg_temp.received('3', 'pet-notice')],
  '{0,0,1}'::int[], 'el aviso de la mascota le llega solo al arrendatario');
select public.send_pet_reminder('cat');
select is(array[pg_temp.received('1', 'pet-reminder'), pg_temp.received('3', 'pet-reminder')], '{0,1}'::int[], 'y el recordatorio');
select public.report_lost_pet('00000000-0000-0000-0000-0000000000d1');
select is(array[pg_temp.received('1', 'pet-lost'), pg_temp.received('3', 'pet-lost'), pg_temp.received('4', 'pet-lost')],
  '{0,1,1}'::int[], 'una mascota perdida se avisa a quienes viven en el condominio');
select set_config('test.house', public.create_announcement('notice', 'Casa 1', '', null, null, null, public.community_today(),
  '{00000000-0000-0000-0000-0000000000a1}', false)::text, true);
select public.publish_announcement(current_setting('test.house')::uuid);
select is(array[pg_temp.received('1', 'announcement'), pg_temp.received('3', 'announcement')], '{0,1}'::int[], 'un aviso para la casa, igual');
select set_config('test.all', public.create_announcement('notice', 'Todos', '', null, null, null, public.community_today(), '{}', false)::text, true);
select public.publish_announcement(current_setting('test.all')::uuid);
select is(pg_temp.received('1', 'announcement'), 1, 'el aviso para todos sí le llega a la dueña');
select is(
  (select total_units from public.announcement_read_counts(array[current_setting('test.all')::uuid])), 2,
  'se cuentan las casas donde vive alguien'
);
select pg_temp.act_as('1');
select results_eq($$select title from public.announcements$$, $$values ('Todos')$$, 'y lee solo el general');

-- * Dueño de una arrendada que vive en otra casa: en la suya sigue como siempre.
select pg_temp.act_as('4');
select is(public.current_unit_ids(), '{00000000-0000-0000-0000-0000000000a2}'::uuid[], 'su casa es donde vive');
select lives_ok($$select pg_temp.comment()$$, 'y comenta en el muro');

-- * El comité conserva lo de su cargo, no lo de la casa.
select pg_temp.act_as('6');
select ok(not public.is_unit_member('00000000-0000-0000-0000-0000000000a3'), 'el del comité no tiene lo de la casa arrendada');
select lives_ok($$select pg_temp.comment()$$, 'pero participa en el muro');

-- * Bloqueado vale como vecino, también aquí.
reset role;
select pg_temp.act_as('5');
insert into public.blocked_people (community_id, person_id) values ('test-condo', '00000000-0000-0000-0000-0000000000b6');
select ok(public.lives_elsewhere('00000000-0000-0000-0000-0000000000b6'), 'bloqueado, el del comité cuenta como vecino que no vive ahí');

-- * Se va el arrendatario y la dueña vuelve. Mientras él vivía ahí tuvo una visita y un certificado. Todo el test ocurre
-- * en el mismo instante (now() no avanza): para que el arriendo sea pasado, se corren las fechas a mano.
set local session_replication_role = replica;
update public.unit_members set created_at = now() - interval '1 year' where person_id = '00000000-0000-0000-0000-0000000000b1';
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking, entered_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Visita', 'Del Arrendatario', '33333333-3', 'none', now() - interval '2 days');
insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', '1', now() - interval '2 days', now() - interval '47 hours', now() - interval '3 days');
insert into public.visitor_passes (community_id, unit_id, authorized_by, visit_on, first_name, last_name, rut, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', current_date - 2, 'Eva', 'Díaz', '22222222-2', now() - interval '3 days');
insert into public.frequent_visitors (community_id, unit_id, first_name, last_name, rut, status, requested_by, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luis', 'Soto', '11111111-1', 'approved', '00000000-0000-0000-0000-0000000000b3', now() - interval '3 days');
insert into public.parcels (community_id, unit_id, recipient_id, recipient_name, for_holders, courier, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', null, 'Otro Nombre', true, 'chilexpress', now() - interval '3 days');
insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id, reporter_id, created_at) values
  ('00000000-0000-0000-0000-0000000000e4', 'test-condo', 'Del arrendatario', 'agua', 'unit', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', now() - interval '3 days');
insert into public.pets (community_id, unit_id, name, species, active, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Gato del arrendatario', 'cat', false, now() - interval '3 days');
-- * Un hijo de la dueña, de baja desde que la arrendaron.
insert into public.people (id, community_id, full_name, email, role, active) values
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Hijo Demo', 'ao-hijo@demo.invalid', 'resident', false);
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b7', 'other');
set local session_replication_role = origin;
set local role authenticated;
select pg_temp.act_as('5');
delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b3';
select lives_ok($$select public.set_unit_rented('00000000-0000-0000-0000-0000000000a1', false)$$, 'la casa ya no se arrienda');
select pg_temp.act_as('1');
select ok(public.is_unit_holder('00000000-0000-0000-0000-0000000000a1'), 'la dueña vuelve a ser titular');
select lives_ok($$select pg_temp.comment()$$, 'y a participar');
select is(
  (select count(*)::int from public.unit_visitor_entries('00000000-0000-0000-0000-0000000000a1', now() - interval '20 days')), 0,
  'pero no ve las visitas de quien arrendó'
);
-- * Función interna: se llama sin el rol de la API, pero con la sesión de la dueña.
reset role;
select ok(
  not public.can_see_certificate('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', now() - interval '2 days'),
  'ni sus certificados'
);
select ok(
  public.can_see_certificate('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', now() - interval '2 years'),
  'los que pidió ella, sí'
);
set local role authenticated;
select is(
  (select coalesce(sum(value), 0)::int from public.indicator_mine('00000000-0000-0000-0000-0000000000a1') where metric = 'unit.visits'), 0,
  'ni las cuentan sus indicadores'
);
select results_eq(
  $$select (select count(*)::int from public.visitor_passes), (select count(*)::int from public.frequent_visitors),
      (select count(*)::int from public.parcels)$$,
  $$values (0, 0, 0)$$, 'ni sus visitas autorizadas, frecuentes o encomiendas'
);
select results_eq(
  $$select distinct person_id from public.parking_reservations$$, $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'de las reservas, solo las de ella'
);
select is_empty(
  $$select title from public.maintenance_requests where title = 'Del arrendatario'
    union all select name from public.pets where not active and name = 'Gato del arrendatario'$$,
  'ni sus solicitudes ni sus mascotas dadas de baja'
);
select is_empty(
  $$select request_id from public.maintenance_viewer_info('{00000000-0000-0000-0000-0000000000e4}')$$,
  'ni preguntando por el id de la solicitud'
);
select pg_temp.act_as('5');
select isnt(
  (select living_since from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b7'), null,
  'su familia, si se reactiva, tampoco: cuenta desde la misma fecha'
);
select is((select count(*)::int from public.visitor_passes), 1, 'la administración ve todo');

-- * Las encomiendas a nombre de los titulares que quedaron de antes no se le avisan.
reset role;
select is(
  (select public.parcel_recipients(p) from public.parcels p where p.for_holders and p.community_id = 'test-condo'), '{}'::uuid[],
  'ni le llega el recordatorio de una encomienda de quien arrendó'
);
set local role authenticated;

-- * Se arrienda otra vez y reactivan al hijo antes de que vuelvan: no ve lo de antes, y al volver cuenta desde ahí.
select pg_temp.act_as('5');
select public.set_unit_rented('00000000-0000-0000-0000-0000000000a1', true);
select is(
  (select living_since from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b7'), 'infinity'::timestamptz,
  'la familia que salió no tiene nada de la casa mientras se arrienda'
);
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b7';
select public.set_unit_rented('00000000-0000-0000-0000-0000000000a1', false);
select is(
  (select living_since from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b7'), now(),
  'reactivado antes, igual cuenta desde que volvieron'
);
-- * Igual si la marca la pone la llegada del arrendatario, con el hijo ya de baja.
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b7';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'tenant');
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b7';
select is(
  (select living_since from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b7'), 'infinity'::timestamptz,
  'con la llegada directa de un arrendatario, tampoco'
);
delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b3';
select public.set_unit_rented('00000000-0000-0000-0000-0000000000a1', false);
select is(
  (select living_since from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b7'), now(),
  'y al volver cuenta desde ahí'
);
update public.unit_members set unit_id = '00000000-0000-0000-0000-0000000000a2' where person_id = '00000000-0000-0000-0000-0000000000b7';
select is(
  (select living_since from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b7'), null,
  'y si se muda, la fecha queda en la casa anterior'
);

select * from finish();
rollback;
