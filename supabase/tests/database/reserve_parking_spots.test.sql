-- * Tests de reservar varios estacionamientos a la vez (pgTAP): todos o ninguno, el máximo y el permiso por obra.
begin;
select plan(11);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.parking_spots (community_id, id, label, accessible)
select 'test-condo', n::text, 'Estacionamiento ' || n, n = 6 from generate_series(1, 6) as n;
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'rm-uno@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Vecino Dos', 'rm-dos@demo.invalid', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rm-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'rm-dos@demo.invalid');

create function pg_temp.act_as(p_user integer) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000c' || p_user, 'role', 'authenticated')::text,
    true
  );
$$;
/** Reserva para la casa `p_unit`, a `p_hour` horas desde el próximo bloque, por una hora. */
create function pg_temp.reserve(p_unit integer, p_spots text[], p_hour integer, p_accepts boolean default false)
returns setof public.parking_reservations language sql as $$
  select * from public.reserve_parking_spots(
    ('00000000-0000-0000-0000-0000000000a' || p_unit)::uuid, p_spots,
    date_trunc('hour', now()) + make_interval(hours => p_hour),
    date_trunc('hour', now()) + make_interval(hours => p_hour + 1), p_accepts
  );
$$;
create function pg_temp.mine() returns integer language sql as $$
  select count(*)::int from public.parking_reservations where permit_id is null;
$$;

set local role authenticated;
select pg_temp.act_as(1);
select throws_ok($$select pg_temp.reserve(1, '{}', 2)$$, '23514', null, 'pide elegir al menos uno');
select throws_ok($$select pg_temp.reserve(2, '{1,2}', 2)$$, '42501', null, 'no reserva para otra vivienda');
select throws_ok($$select pg_temp.reserve(1, '{1,6}', 2)$$, '23514', null, 'el de discapacidad pide aceptar');
select throws_ok($$select pg_temp.reserve(1, '{1,2,3,4}', 2)$$, '23514', null, 'no pasa el máximo de la vivienda');
select is(pg_temp.mine(), 0, 'y no queda ninguna de las que sí cabían');
select is((select count(*)::int from pg_temp.reserve(1, '{3,1,1}', 2)), 2, 'reserva varios; uno repetido cuenta una vez');

select pg_temp.act_as(2);
select throws_ok($$select pg_temp.reserve(2, '{2,3}', 2)$$, '23P01', null, 'si otro vecino ya tomó uno, falla');
select is(pg_temp.mine(), 0, 'y no se reserva ninguno');

-- * El permiso por obra descuenta uno del máximo, aunque ocupe varios días.
select lives_ok(
  $$select public.create_work_permit('00000000-0000-0000-0000-0000000000a2', '5', 'BBCC12', 'Cambio de piso en el living',
      (now() at time zone 'America/Santiago')::date + 1, (now() at time zone 'America/Santiago')::date + 3, 'all-day')$$,
  'la casa 2 registra un permiso por obra'
);
select throws_ok($$select pg_temp.reserve(2, '{1,2,4}', 4)$$, '23514', null, 'con el permiso ya no caben tres');
select is((select count(*)::int from pg_temp.reserve(2, '{2,4}', 4)), 2, 'pero sí dos');

select * from finish();
rollback;
