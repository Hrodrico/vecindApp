-- * Tests de lo que deja un hogar en la casa (pgTAP): quien llega ve lo suyo y lo nuevo, no lo de quien vivió antes.
begin;
select plan(39);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label, rented) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1', true),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2', false),
  ('00000000-0000-0000-0000-0000000000a3', 'test-condo', 'casa-3', 'Casa 3', false);
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Anterior Demo', 'ph-1@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Pareja Anterior', 'ph-2@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Nueva Demo', 'ph-3@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Hija Nueva', 'ph-4@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'ph-5@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Dueño Demo', 'ph-6@demo.invalid', 'resident');
-- * La carga inicial, sin sesión, no pone fecha.
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'tenant'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'tenant'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b6', 'owner');
select is((select count(*)::int from public.unit_members where living_since is not null), 0, 'quienes ya viven ahí siguen igual');
insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'ph-' || n || '@demo.invalid' from generate_series(1, 6) n;
insert into public.parking_spots (community_id, id, label) values ('test-condo', '1', 'E1'), ('test-condo', '2', 'E2'), ('test-condo', '3', 'E3');

create function pg_temp.act_as(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;
create function pg_temp.since(p_digit text) returns timestamptz language sql security definer as $$
  select living_since from public.unit_members where person_id = ('00000000-0000-0000-0000-0000000000b' || p_digit)::uuid;
$$;

-- * Todo es de hace un mes: en el test, now() no avanza.
set local session_replication_role = replica;
insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '1', now() - interval '20 days', now() - interval '19 days', now() - interval '30 days'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '2', now() + interval '1 day', now() + interval '26 hours', now() - interval '30 days');
insert into public.visitor_passes (community_id, unit_id, authorized_by, first_name, last_name, rut, visit_on, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Ana', 'Demo', '12345678-5', current_date - 20, now() - interval '30 days');
insert into public.frequent_visitors (community_id, unit_id, first_name, last_name, rut, relation, status, requested_by, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luis', 'Demo', '11111111-1', 'family', 'approved', null, now() - interval '30 days');
insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'chilexpress', current_date);
insert into public.pets (id, community_id, unit_id, name, species, active, deactivated_at, created_at) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat', false, now() - interval '1 day', now() - interval '30 days'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a2', 'Rocco', 'dog', true, null, now() - interval '30 days');
set local session_replication_role = origin;
set local role authenticated;

-- * Se va uno y queda su pareja: lo de la casa sigue.
select pg_temp.act_as('5');
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b1';
select is((select count(*)::int from public.parking_reservations where cancelled_at is null), 2, 'si alguien queda en la casa, sus reservas siguen');
select pg_temp.act_as('2');
select is((select count(*)::int from public.parking_reservations), 2, 'y quien queda las ve');
select is((select count(*)::int from public.visitor_passes), 1, 'con las visitas autorizadas');

-- * Se va la última persona.
select pg_temp.act_as('5');
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b2';
select is((select count(*)::int from public.parking_reservations where cancelled_at is null and starts_at > now()), 0, 'al quedar vacía se cancelan las reservas futuras');
select is((select count(*)::int from public.parking_reservations where cancelled_at is null), 1, 'y no las pasadas');
select is((select status::text from public.frequent_visitors), 'removed', 'salen las visitas frecuentes que agregó la administración');
select is((select count(*)::int from public.expected_parcels), 0, 'y las encomiendas esperadas');

-- * Llega otra arrendataria.
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'tenant');
select is(pg_temp.since('3'), now(), 'quien llega a una casa vacía cuenta desde ahora');
select pg_temp.act_as('3');
select ok(public.is_unit_holder('00000000-0000-0000-0000-0000000000a1'), 'la nueva arrendataria es titular');
select is((select count(*)::int from public.parking_reservations), 0, 'no ve las reservas del hogar anterior');
select is((select count(*)::int from public.visitor_passes), 0, 'ni sus visitas autorizadas');
select is((select count(*)::int from public.frequent_visitors), 0, 'ni las frecuentes');
select is((select count(*)::int from public.pets where not active), 0, 'ni sus mascotas dadas de baja');
select pg_temp.act_as('5');
select is((select count(*)::int from public.parking_reservations), 2, 'la administración sigue viendo todo');
select is((select count(*)::int from public.visitor_passes), 1, 'también las visitas');

-- * Una encomienda del hogar anterior, a nombre de otro, no la retira la nueva; una de ahora, sí.
reset role;
set local session_replication_role = replica;
insert into public.parcels (id, community_id, unit_id, recipient_name, for_holders, packages, courier, created_at, received_at) values
  ('00000000-0000-0000-0000-0000000000f1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Tío Demo', true, 1, 'chilexpress', now() - interval '5 days', now() - interval '5 days'),
  ('00000000-0000-0000-0000-0000000000f2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Tía Demo', true, 1, 'chilexpress', now(), now());
set local session_replication_role = origin;
set local role authenticated;
select pg_temp.act_as('5');
select throws_ok(
  $$select public.deliver_parcel('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b3')$$,
  '42501', null, 'la nueva no retira una encomienda del hogar anterior'
);
select lives_ok(
  $$select public.deliver_parcel('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b3')$$,
  'y sí una que llegó con ella'
);

-- * Su hija llega después: desde que llegó la familia.
reset role;
update public.unit_members set living_since = now() - interval '10 days' where person_id = '00000000-0000-0000-0000-0000000000b3';
set local role authenticated;
select pg_temp.act_as('5');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', 'other');
select is(pg_temp.since('4'), now() - interval '10 days', 'un familiar ve desde que llegó su familia');

-- * Vuelve por error de baja, o de verdad, alguien del hogar anterior.
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b2';
select is(pg_temp.since('2'), null, 'quien se reactiva sin que nadie llegara después sigue igual');
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b2';
reset role;
update public.people set deactivated_at = now() - interval '20 days' where id = '00000000-0000-0000-0000-0000000000b2';
set local role authenticated;
select pg_temp.act_as('5');
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b2';
select is(pg_temp.since('2'), now() - interval '10 days', 'si llegó otro hogar, no ve lo de en medio por la fecha antigua');
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b2';

-- * Mudanza: lo que se traslada se sigue viendo y lo de la casa nueva, no.
reset role;
set local session_replication_role = replica;
insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', null, '3', now() + interval '1 day', now() + interval '26 hours', now() - interval '5 days'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', '1', now() - interval '3 days', now() - interval '2 days', now() - interval '5 days');
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking, entered_at, exited_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', 'visit', 'Eva', 'Demo', '12345678-5', 'none', now() - interval '3 days', now() - interval '2 days');
update public.unit_members set created_at = now() - interval '10 days' where person_id = '00000000-0000-0000-0000-0000000000b3';
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b4';
set local session_replication_role = origin;
set local role authenticated;
select pg_temp.act_as('5');
select lives_ok(
  $$select public.move_person('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'owner')$$,
  'la arrendataria compra otra casa y se muda'
);
select is(pg_temp.since('3'), now(), 'en la casa nueva cuenta desde ahora');
select pg_temp.act_as('3');
select is((select count(*)::int from public.parking_reservations), 1, 've la reserva que se trajo y no las de esa casa');
select is((select spot_id from public.parking_reservations), '3', 'es la suya');
select is((select count(*)::int from public.unit_visitor_entries('00000000-0000-0000-0000-0000000000a3', now() - interval '30 days')), 0, 'ni las visitas que recibió esa casa');

-- * El hogar de en medio ya no está registrado en la casa: igual se sabe que llegó.
reset role;
delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b4';
update public.unit_members set living_since = null where person_id = '00000000-0000-0000-0000-0000000000b2';
update public.people set deactivated_at = now() - interval '20 days' where id = '00000000-0000-0000-0000-0000000000b2';
set local role authenticated;
select pg_temp.act_as('5');
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b2';
select is(pg_temp.since('2'), now(), 'quien se reactiva no ve lo de un hogar que llegó y ya se mudó');
-- * Tampoco si ese hogar entró al reactivarse, o era el dueño que volvió, y después salió.
reset role;
delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b2';
insert into public.people (id, community_id, full_name, role, active, deactivated_at) values
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'De Baja Uno', 'resident', false, now() - interval '20 days'),
  ('00000000-0000-0000-0000-0000000000b8', 'test-condo', 'De Baja Dos', 'resident', false, now() - interval '30 days');
insert into public.unit_members (community_id, unit_id, person_id, relation)
  select 'test-condo', '00000000-0000-0000-0000-0000000000a1', id, 'tenant' from public.people
  where id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000b8');
update public.unit_members set living_since = null
  where person_id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000b8');
-- * Un hogar llegó hace 25 días: después de irse la segunda, antes de irse la primera.
update public.unit_arrivals set arrived_at = now() - interval '25 days';
set local role authenticated;
select pg_temp.act_as('5');
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b8';
delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b8';
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b7';
select is(pg_temp.since('7'), now(), 'ni lo de un hogar que entró al reactivarse');
reset role;
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b7';
update public.unit_members set living_since = null where person_id = '00000000-0000-0000-0000-0000000000b7';
update public.people set deactivated_at = now() - interval '20 days' where id = '00000000-0000-0000-0000-0000000000b7';
update public.unit_arrivals set arrived_at = now() - interval '25 days';
insert into public.people (id, community_id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000b9', 'test-condo', 'Dueño De La Uno', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b9', 'owner');
set local role authenticated;
select pg_temp.act_as('5');
select public.set_unit_rented('00000000-0000-0000-0000-0000000000a1', false);
delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b9';
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b7';
select is(pg_temp.since('7'), now(), 'ni lo del dueño que volvió y después se fue');
select throws_ok('select 1 from public.unit_arrivals', '42501', null, 'y cuándo llegó cada hogar no lo lee nadie desde la app');

-- * El dueño que arrendó y volvió puede dar de baja a su mascota, registrada antes.
select pg_temp.act_as('5');
select public.set_unit_rented('00000000-0000-0000-0000-0000000000a2', true);
select public.set_unit_rented('00000000-0000-0000-0000-0000000000a2', false);
update public.pets set active = true where id = '00000000-0000-0000-0000-0000000000d2';
reset role;
update public.unit_members set living_since = now() - interval '1 day' where person_id = '00000000-0000-0000-0000-0000000000b6';
set local role authenticated;
select pg_temp.act_as('6');
select is((select count(*)::int from public.pets), 1, 'el dueño que volvió ve a su mascota');
select lives_ok(
  $$update public.pets set active = false where id = '00000000-0000-0000-0000-0000000000d2' returning id$$,
  'y la puede dar de baja'
);
select is((select count(*)::int from public.pets where not active), 1, 'y la sigue viendo entre las de baja');

-- * Quitar a la última persona de una casa: salen sus vehículos y mascotas.
select throws_ok(
  $$select public.leave_unit('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'un vecino no se quita solo'
);
select pg_temp.act_as('5');
update public.pets set active = true where id = '00000000-0000-0000-0000-0000000000d2';
insert into public.vehicles (id, community_id, unit_id, plate) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '00000000-0000-0000-0000-0000000000a2', 'BBCC12');
select lives_ok(
  $$select public.leave_unit('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000a2', array['00000000-0000-0000-0000-0000000000e1']::uuid[], array['00000000-0000-0000-0000-0000000000d2']::uuid[])$$,
  'la administración quita al dueño con lo de la casa'
);
select is((select count(*)::int from public.vehicles) + (select count(*)::int from public.pets where active), 0, 'sale su vehículo y su mascota');
select is((select active from public.people where id = '00000000-0000-0000-0000-0000000000b6'), true, 'y él sigue en la app');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b6', 'owner');
select pg_temp.act_as('6');

-- * Nadie de los vecinos cambia su fecha.
select is_empty($$update public.unit_members set living_since = null returning unit_id$$, 'un vecino no cambia su propia fecha');
select throws_ok(
  $$select public.household_since('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b6', 'owner')$$,
  '42501', null, 'ni llama a la función interna'
);

select * from finish();
rollback;
