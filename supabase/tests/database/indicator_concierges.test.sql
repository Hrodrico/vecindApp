-- * Tests de las horas por conserje (pgTAP): horas y turnos del mes cerrado y del en curso, y solo para la
-- * administración. Se revierte al final.
begin;
select plan(8);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ic-ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'ic-beto@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'ic-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'ic-admin@demo.invalid', 'admin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ic-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'ic-beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'ic-caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'ic-admin@demo.invalid');
insert into public.concierges (id, community_id, rut, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '11111111-1', 'Rosa', 'Pérez'),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', '22222222-2', 'Luis', 'Soto');

create function pg_temp.last_month() returns timestamptz language sql as $$
  select (date_trunc('month', now() at time zone 'America/Santiago') - interval '1 month') at time zone 'America/Santiago';
$$;
create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

/**
 * * Mes pasado: Rosa cerró un turno a las 8 horas y otro venció a las 12 (sin cerrarlo); Luis cerró uno después de
 * * su cambio de turno, que cuenta solo hasta el cambio. Hace 3 meses, uno que ya no entra. Este mes, Rosa sigue de
 * * turno desde hace media hora.
 */
insert into public.concierge_shifts (community_id, concierge_id, person_id, started_at, ends_at, ended_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b4',
   pg_temp.last_month() + interval '2 days 8 hours', pg_temp.last_month() + interval '2 days 20 hours',
   pg_temp.last_month() + interval '2 days 16 hours'),
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b4',
   pg_temp.last_month() + interval '3 days 8 hours', pg_temp.last_month() + interval '3 days 20 hours', null),
  ('test-condo', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b4',
   pg_temp.last_month() + interval '4 days 20 hours', pg_temp.last_month() + interval '5 days 8 hours',
   pg_temp.last_month() + interval '5 days 10 hours'),
  ('test-condo', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b4',
   pg_temp.last_month() - interval '2 months', pg_temp.last_month() - interval '2 months' + interval '12 hours', null),
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b4',
   now() - interval '30 minutes', now() + interval '11 hours', null);

set local role authenticated;
select pg_temp.login('5');
select is(
  (select minutes from public.indicator_concierges() where concierge_id = '00000000-0000-0000-0000-0000000000e1'
     and month = public.local_month(pg_temp.last_month(), 'America/Santiago')),
  1200,
  'suma las horas de cada turno: el cerrado hasta que se cerró y el vencido hasta el cambio de turno'
);
select is(
  (select shifts from public.indicator_concierges() where concierge_id = '00000000-0000-0000-0000-0000000000e1'
     and month = public.local_month(pg_temp.last_month(), 'America/Santiago')),
  2,
  'y cuenta sus turnos'
);
select is(
  (select minutes from public.indicator_concierges() where concierge_id = '00000000-0000-0000-0000-0000000000e2'
     and month = public.local_month(pg_temp.last_month(), 'America/Santiago')),
  720,
  'un turno cerrado después del cambio cuenta solo hasta el cambio'
);
select is(
  (select minutes from public.indicator_concierges() where concierge_id = '00000000-0000-0000-0000-0000000000e1'
     and month = public.local_month(now() - interval '30 minutes', 'America/Santiago')),
  30,
  'el turno abierto cuenta hasta ahora'
);
select is(
  (select count(*)::int from public.indicator_concierges()),
  3,
  'solo el mes cerrado y el en curso'
);

-- * Quién ve.
select pg_temp.login('1');
select is((select count(*)::int from public.indicator_concierges()), 0, 'una vecina no lo ve');
select pg_temp.login('2');
select is((select count(*)::int from public.indicator_concierges()), 0, 'el comité no lo ve');
select pg_temp.login('4');
select is((select count(*)::int from public.indicator_concierges()), 0, 'la conserjería no lo ve');

select * from finish();
rollback;
