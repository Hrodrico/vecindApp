-- * Tests de los avisos al celular (pgTAP): quién los enciende, los dispositivos de cada persona, qué notificaciones
-- * se envían y que sin configurar no se envía nada ni se impide registrar.
begin;
select plan(24);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rita Vecina', 'rita@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Vecino', 'hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Ana Admin', 'ana@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Sergio Super', 'sergio@demo.invalid', 'superadmin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rita@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'sergio@demo.invalid');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- * Solo el super administrador los enciende.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select throws_ok($$select public.set_toggle_enabled('pushNotices', true)$$, '42501', null, 'la administración no los enciende');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c5');
select lives_ok($$select public.set_toggle_enabled('pushNotices', true)$$, 'el super administrador sí');
reset role;
select ok(
  (select 'pushNotices' = any (enabled_toggles) from public.community_settings where community_id = 'test-condo'),
  'parten apagados: se guardan entre los encendidos'
);

-- * Dispositivos: cada persona guarda, ve y borra solo los suyos, sin leer sus claves.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select lives_ok($$select public.save_push_subscription('https://push.example.com/rita', 'clave', 'auth')$$, 'guarda su dispositivo');
select is((select count(*)::int from (select id from public.push_subscriptions) s), 1, 've el suyo');
select throws_ok('select endpoint from public.push_subscriptions', '42501', null, 'las claves no se leen por la API');
select throws_ok(
  $$insert into public.push_subscriptions (community_id, person_id, endpoint, p256dh, auth)
    values ('test-condo', '00000000-0000-0000-0000-0000000000b2', 'https://push.example.com/x', 'k', 'a')$$,
  '42501', null, 'nadie los crea sin la función'
);
select throws_ok($$select public.save_push_subscription('http://push.example.com/x', 'k', 'a')$$, '23514', null, 'solo direcciones https');
select throws_ok($$select * from public.push_deliveries('{}')$$, '42501', null, 'un vecino no pide los envíos');
select throws_ok($$select public.forget_push_subscriptions('{}')$$, '42501', null, 'ni borra los de otros por su dirección');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select is((select count(*)::int from (select id from public.push_subscriptions) s), 0, 'otra persona no lo ve');
reset role;
create temp table rita_device as select id from public.push_subscriptions;
grant select on rita_device to authenticated;
set local role authenticated;
select public.delete_push_subscription((select id from rita_device));
reset role;
select is((select count(*)::int from public.push_subscriptions), 1, 'ni lo borra');

-- * El mismo dispositivo con otra cuenta: pasa a la nueva.
set local role authenticated;
select public.save_push_subscription('https://push.example.com/rita', 'clave', 'auth');
reset role;
select results_eq(
  'select person_id from public.push_subscriptions',
  $$values ('00000000-0000-0000-0000-0000000000b2'::uuid)$$,
  'el dispositivo pasa a quien lo activó al final'
);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select public.save_push_subscription('https://push.example.com/' || n, 'clave', 'auth') from generate_series(1, 12) n;
reset role;
select is(
  (select count(*)::int from public.push_subscriptions where person_id = '00000000-0000-0000-0000-0000000000b1'),
  10, 'hasta 10 dispositivos por persona'
);
delete from public.push_subscriptions where endpoint not in ('https://push.example.com/rita', 'https://push.example.com/12');

-- * Llegada de una visita frecuente: solo a los titulares y solo si es frecuente.
insert into public.frequent_visitors (id, community_id, unit_id, first_name, last_name, rut, status) values
  ('00000000-0000-0000-0000-0000000000f1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Marta', 'Rojas', '11111111-1', 'approved');
delete from public.notifications;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking)
values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Pedro', 'Pérez', '22222222-2', 'none');
reset role;
select is((select count(*)::int from public.notifications), 0, 'una visita común no avisa');
set local role authenticated;
select lives_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking, frequent_visitor_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Marta', 'Rojas', '11111111-1', 'none',
      '00000000-0000-0000-0000-0000000000f1')$$,
  'registra la frecuente, aunque los avisos no estén configurados'
);
reset role;
select results_eq(
  $$select person_id, kind, data ->> 'visitorName', data ->> 'unitLabel' from public.notifications$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid, 'frequent-arrived', 'Marta Rojas', 'Casa 1')$$,
  'avisa al titular, no al resto de la casa'
);
select is((select count(*)::int from net.http_request_queue), 0, 'sin push_url ni push_secret no se llama a nadie');

-- * Configurado: una llamada por sentencia, solo con lo que va al celular.
select vault.create_secret('https://app.example.com/api/push', 'push_url');
select vault.create_secret('secreto', 'push_secret');
delete from public.notifications;
insert into public.notifications (id, community_id, person_id, kind, data) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000b1', 'parcel-arrived', '{"letter": true, "courier": "tienda"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000b1', 'wall-post', '{}'),
  ('00000000-0000-0000-0000-0000000000d3', 'test-condo', '00000000-0000-0000-0000-0000000000b3', 'pet-lost', '{}');
select results_eq(
  $$select url, convert_from(body, 'utf8')::jsonb, headers ->> 'Authorization' from net.http_request_queue$$,
  $$values ('https://app.example.com/api/push', '{"ids": ["00000000-0000-0000-0000-0000000000d1"]}'::jsonb, 'Bearer secreto')$$,
  'una llamada, sin el muro ni quien no tiene dispositivos'
);

-- * Lo que recibe la app: el tipo y el dispositivo, sin detalle.
set local role service_role;
select results_eq(
  $$select kind, letter, named, endpoint from public.push_deliveries(array[
      '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2']::uuid[])$$,
  $$values ('parcel-arrived', true, false, 'https://push.example.com/12')$$,
  'solo lo que va al celular'
);
reset role;
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b1';
select is_empty(
  $$select * from public.push_deliveries(array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'a una persona dada de baja no le llega'
);
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b1';
update public.notifications set created_at = now() - interval '2 hours' where id = '00000000-0000-0000-0000-0000000000d1';
select is_empty(
  $$select * from public.push_deliveries(array['00000000-0000-0000-0000-0000000000d1']::uuid[])$$,
  'ni una de hace horas'
);

-- * Apagados, no salen; y los dispositivos que ya no existen se olvidan.
delete from net.http_request_queue;
update public.community_settings set enabled_toggles = '{}' where community_id = 'test-condo';
insert into public.notifications (community_id, person_id, kind) values
  ('test-condo', '00000000-0000-0000-0000-0000000000b1', 'parcel-arrived');
select is((select count(*)::int from net.http_request_queue), 0, 'apagados, no se llama a nadie');
set local role service_role;
select is(public.forget_push_subscriptions('{https://push.example.com/12}'), 1, 'olvida el dispositivo que ya no existe');
reset role;

select * from finish();
rollback;
