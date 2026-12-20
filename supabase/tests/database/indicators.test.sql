-- * Tests de los indicadores (pgTAP): totales por mes, quién ve qué, cuadratura con el detalle por vivienda,
-- * meses congelados tras el borrado por plazo y el registro de ingresos. Se revierte al final.
begin;
select plan(20);

-- * Datos ficticios: dos casas con su vecina, comité, conserjería y administración, y un estacionamiento.
insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.parking_spots (community_id, id, label) values ('test-condo', '6', 'Estacionamiento 6');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ind-ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'ind-beto@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'ind-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'ind-admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ind-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'ind-beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'ind-caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'ind-admin@demo.invalid');

/**
 * * Reservas: dos de la Casa 1 y una de la Casa 2 este mes, una del mes pasado y una de hace 20 meses, que ya
 * * cae fuera del plazo de conservación (18 meses por defecto). Más una cancelada por la conserjería.
 */
insert into public.parking_reservations (id, community_id, unit_id, person_id, spot_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000b1', '6', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 1 hour', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 3 hours'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000b1', '6', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 5 hours', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 6 hours'),
  ('00000000-0000-0000-0000-0000000000d3', 'test-condo', '00000000-0000-0000-0000-0000000000a2',
   '00000000-0000-0000-0000-0000000000b2', '6', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 8 hours', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 9 hours'),
  ('00000000-0000-0000-0000-0000000000d4', 'test-condo', '00000000-0000-0000-0000-0000000000a2',
   '00000000-0000-0000-0000-0000000000b2', '6', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') - interval '15 days', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') - interval '15 days' + interval '1 hour'),
  ('00000000-0000-0000-0000-0000000000d5', 'test-condo', '00000000-0000-0000-0000-0000000000a2',
   '00000000-0000-0000-0000-0000000000b2', '6', now() - interval '20 months', now() - interval '20 months' + interval '1 hour');
insert into public.parking_reservations (id, community_id, unit_id, person_id, spot_id, starts_at, ends_at, cancelled_at, cancelled_by)
values ('00000000-0000-0000-0000-0000000000d6', 'test-condo', '00000000-0000-0000-0000-0000000000a1',
  '00000000-0000-0000-0000-0000000000b1', '6', (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 10 hours',
  (date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago') + interval '1 day 11 hours', now(), '00000000-0000-0000-0000-0000000000b4');

select public.refresh_indicators('test-condo', true);

create function pg_temp.total(p_metric text, p_month date) returns numeric language sql as $$
  select sum(value) from public.indicator_months
  where community_id = 'test-condo' and metric = p_metric and month = p_month;
$$;
create function pg_temp.this_month() returns date language sql as $$
  select public.local_month(now(), 'America/Santiago');
$$;
create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

-- * Totales.
select is(pg_temp.total('parking.reservations', pg_temp.this_month()), 3::numeric, 'cuenta las reservas del mes, sin las canceladas');
select is(pg_temp.total('parking.minutes', pg_temp.this_month()), 240::numeric, 'y sus minutos');
select is(pg_temp.total('parking.staff_cancelled', pg_temp.this_month()), 1::numeric, 'y las que canceló la caseta');
select is(
  pg_temp.total('parking.reservations', public.local_month(now() - interval '20 months', 'America/Santiago')),
  1::numeric,
  'al crearse, toma también la historia que ya existe'
);

-- * Cuadratura: en los meses con datos, la suma por vivienda es igual al total guardado.
set local role authenticated;
select pg_temp.login('5');
select is(
  (select count(*)::int from (
    select u.month, sum(u.value) s from public.indicator_units(24) u where u.metric = 'parking.reservations' group by u.month
  ) d full join (
    select i.month, i.value s from public.indicators(24) i where i.metric = 'parking.reservations'
      and i.month >= (select from_month from public.indicator_detail_from() where area = 'parking')
  ) t using (month) where d.s is distinct from t.s),
  0,
  'la suma por vivienda cuadra con el total en cada mes con detalle'
);
select ok(
  not exists (select 1 from public.indicator_units(24) where month = public.local_month(now() - interval '20 months', 'America/Santiago')),
  'un mes incompleto por el plazo de conservación no tiene detalle por vivienda'
);
select ok(exists (select 1 from public.indicators() where metric = 'parking.staff_cancelled'), 'la administración ve todo');

-- * Quién ve qué.
select pg_temp.login('1');
select ok(exists (select 1 from public.indicators() where metric = 'parking.reservations'), 'la vecina ve los estacionamientos');
select ok(not exists (select 1 from public.indicators() where metric not like 'parking.%' and metric not like 'maintenance.%'),
  'y nada fuera de estacionamientos y solicitudes');
select ok(not exists (select 1 from public.indicators() where metric = 'parking.staff_cancelled'), 'ni lo que es de la administración');
select is((select count(*)::int from public.indicator_units()), 0, 'la vecina no ve el detalle por vivienda');
select is((select count(*)::int from public.indicator_snapshot()), 0, 'ni el uso de la app');
select throws_ok($$select * from public.indicator_months$$, '42501', null, 'nadie lee la tabla directo');

select pg_temp.login('2');
select ok(not exists (select 1 from public.indicators() where metric = 'parking.staff_cancelled'),
  'el comité no ve las cancelaciones de la caseta');
select is((select count(*)::int from public.indicator_units()), 0, 'ni el detalle por vivienda');
select ok(exists (select 1 from public.indicator_snapshot() where metric = 'app.never_units'), 'pero sí el uso de la app');

select pg_temp.login('4');
select is((select count(*)::int from public.indicators()), 0, 'la conserjería no ve indicadores');
reset role;

-- * Meses congelados: borrar lo que pasó el plazo no baja el total; un mes completo sí se recalcula.
delete from public.parking_reservations where id in ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000d5');
select public.refresh_indicators('test-condo');
select is(
  pg_temp.total('parking.reservations', public.local_month(now() - interval '20 months', 'America/Santiago')),
  1::numeric,
  'un mes ya tocado por el borrado queda congelado'
);
select is(
  pg_temp.total('parking.reservations', (pg_temp.this_month() - interval '1 month')::date),
  null,
  'un mes con todos sus datos se recalcula'
);

-- * Uso de la app: un ingreso marca la vivienda de la persona en el mes.
update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000000c1';
select public.refresh_indicators('test-condo');
select is(pg_temp.total('app.active_units', pg_temp.this_month()), 1::numeric, 'un ingreso cuenta su vivienda en el mes');

select * from finish();
rollback;
