-- * Tests de "Tu vivienda" (pgTAP): visitas y reservas de la vivienda desde que la persona vive ahí, y solo sus
-- * encomiendas y solicitudes. Se revierte al final.
begin;
select plan(9);

-- * La Casa 1 de Ana y, desde hace 3 días, de su cónyuge Carla; la Casa 2 de Beto.
insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.parking_spots (community_id, id, label) values ('test-condo', '6', 'Estacionamiento 6');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'im-ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'im-beto@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Carla Demo', 'im-carla@demo.invalid', 'resident');
-- * Sin los triggers de auditoría, que pondrían created_at en la hora actual.
set local session_replication_role = replica;
insert into public.unit_members (community_id, unit_id, person_id, relation, created_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner', now() - interval '3 years'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner', now() - interval '3 years'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'owner_spouse', now() - interval '3 days');
set local session_replication_role = origin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'im-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'im-beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'im-carla@demo.invalid');

-- * Dos visitas de la Casa 1 (una de hace 5 días, antes de que llegara Carla) y una de la Casa 2.
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, foreign_id, parking, entered_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Lucía', 'Gómez', 'AAB123456', 'none', now() - interval '1 hour'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Pedro', 'Ruiz', 'AAB123457', 'none', now() - interval '5 days'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'visit', 'Marta', 'Paz', 'AAB123458', 'none', now() - interval '1 hour');
-- * Una reserva de 2 horas de la Casa 1, hecha por Ana.
insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '6',
   now() - interval '2 hours', now());
-- * Dos encomiendas para Ana y una para Carla.
insert into public.parcels (community_id, unit_id, recipient_id, recipient_name, courier, received_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Ana Demo', 'falabella', now() - interval '1 hour'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Ana Demo', 'falabella', now() - interval '2 hours'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'Carla Demo', 'falabella', now() - interval '1 hour');
-- * Una solicitud que reportó Ana.
insert into public.maintenance_requests (community_id, title, category, scope, unit_id, reporter_id) values
  ('test-condo', 'Filtración', 'lighting', 'unit', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;
create function pg_temp.mine(p_metric text, p_unit text default '00000000-0000-0000-0000-0000000000a1') returns numeric language sql as $$
  select coalesce(sum(value), 0) from public.indicator_mine(p_unit::uuid) where metric = p_metric;
$$;

set local role authenticated;
select pg_temp.login('1');
select is(pg_temp.mine('unit.visits'), 2::numeric, 'cuenta las visitas de su vivienda');
select is(pg_temp.mine('unit.parking_minutes'), 120::numeric, 'y los minutos reservados por la vivienda');
select is(pg_temp.mine('own.parcels'), 2::numeric, 'solo sus encomiendas, no las de su cónyuge');
select is(pg_temp.mine('own.requests'), 1::numeric, 'y las solicitudes que reportó');
select is(pg_temp.mine('unit.visits', '00000000-0000-0000-0000-0000000000a2'), 0::numeric, 'nada de una vivienda que no es suya');

select pg_temp.login('3');
select is(pg_temp.mine('unit.visits'), 1::numeric, 'la cónyuge ve las visitas de la casa solo desde que vive ahí');
select is(pg_temp.mine('unit.reservations'), 1::numeric, 'y las reservas de la casa, aunque las haya hecho otro');
select is(pg_temp.mine('own.parcels'), 1::numeric, 'y solo su encomienda');

select set_config('request.jwt.claims', '', true);
select is((select count(*)::int from public.indicator_mine(null)), 0, 'sin sesión no hay nada');

select * from finish();
rollback;
