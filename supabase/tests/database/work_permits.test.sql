-- * Tests del permiso por obra (pgTAP): quién lo registra, sus topes, la pausa, qué ocupa y quién lo ve.
begin;
select plan(52);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.parking_spots (community_id, id, label)
select 'test-condo', n::text, 'Estacionamiento ' || n from generate_series(1, 4) as n;
insert into public.parking_spots (community_id, id, label, active) values ('test-condo', '9', 'Cerrado', false);
insert into public.units (id, community_id, code, label)
select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'test-condo', 'casa-' || n, 'Casa ' || n
from generate_series(1, 3) as n;
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rita Vecina', 'rita@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Vecino', 'hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Otro Vecino', 'otro@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin', 'admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Tercera Vecina', 'tercera@demo.invalid', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b6', 'tenant');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rita@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'otro@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'tercera@demo.invalid');

create function pg_temp.act_as(p_user integer) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000c' || p_user, 'role', 'authenticated')::text,
    true
  );
$$;
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'America/Santiago')::date;
$$;
-- * Desde mañana por defecto: de noche, "hoy de día" ya no tendría horario.
create function pg_temp.permit(
  p_unit integer, p_spot text, p_from integer default 1, p_to integer default 7, p_schedule text default 'daytime'
) returns uuid language sql as $$
  select public.create_work_permit(
    ('00000000-0000-0000-0000-0000000000a' || p_unit)::uuid, p_spot, 'BBCC12', 'Cambio de piso',
    pg_temp.today() + p_from, pg_temp.today() + p_to, p_schedule
  );
$$;
create function pg_temp.notified(p_kind text) returns text language sql as $$
  select string_agg(p.full_name, ', ' order by p.full_name)
  from public.notifications n join public.people p on p.id = n.person_id
  where n.community_id = 'test-condo' and n.kind = p_kind;
$$;
create temp table permit (name text primary key, id uuid);
grant select, insert on permit to authenticated;

-- * Lo registran solo los titulares y dentro de los plazos.
set local role authenticated;
select pg_temp.act_as(2);
select throws_ok($$select pg_temp.permit(1, '1')$$, '42501', null, 'un residente no lo registra');
select pg_temp.act_as(3);
select throws_ok($$select pg_temp.permit(1, '1')$$, '42501', null, 'ni el titular de otra casa');
select pg_temp.act_as(4);
select throws_ok($$select pg_temp.permit(1, '1')$$, '42501', null, 'ni la caseta');
select pg_temp.act_as(1);
select throws_ok($$select pg_temp.permit(1, '1', -1, 3)$$, '23514', null, 'no desde un día que pasó');
select throws_ok($$select pg_temp.permit(1, '1', 15, 16)$$, '23514', null, 'ni con más de 2 semanas de anticipación');
select throws_ok($$select pg_temp.permit(1, '1', 1, 15)$$, '23514', null, 'ni por más de 2 semanas');
select throws_ok($$select pg_temp.permit(1, '1', 3, 2)$$, '23514', null, 'ni al revés');
select throws_ok($$select pg_temp.permit(1, '9')$$, '23514', null, 'ni en uno cerrado');
select throws_ok($$select pg_temp.permit(1, '1', 1, 7, 'noche')$$, '23514', null, 'ni en otro horario');
select lives_ok($$insert into permit select 'rita', pg_temp.permit(1, '1')$$, 'la titular lo registra');
select throws_ok($$select pg_temp.permit(1, '2', 10, 12)$$, '23514', null, 'uno por casa');
select throws_ok(
  $$update public.parking_work_permits set ends_on = ends_on + 30$$, '42501', null, 'nadie lo cambia sin la función'
);

-- * Ocupa su estacionamiento cada día de 8 a 20.
select is((select count(*)::int from public.parking_reservations), 7, 'un horario por día');
select is(
  (select min((starts_at at time zone 'America/Santiago')::time) || ' ' || max((ends_at at time zone 'America/Santiago')::time)
   from public.parking_reservations),
  '08:00:00 20:00:00', 'de 8:00 a 20:00'
);
select is(
  public.cancel_parking_reservation((select id from public.parking_reservations order by starts_at limit 1)), false,
  'un día suelto no se cancela'
);
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, permit_id)
    select community_id, unit_id, person_id, '3', starts_at, ends_at, permit_id from public.parking_reservations limit 1$$,
  '42501', null, 'ni se agrega una reserva a nombre del permiso'
);

-- * Los demás solo saben que está ocupado; de noche lo pueden reservar.
select pg_temp.act_as(3);
select is((select count(*)::int from public.parking_work_permits), 0, 'otra casa (y el comité) no lo ve');
select is((select count(*)::int from public.parking_busy_slots(now())), 7, 'pero sí que está ocupado');
select throws_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', '1',
      (pg_temp.today() + 1 + time '18:00') at time zone 'America/Santiago',
      (pg_temp.today() + 1 + time '21:00') at time zone 'America/Santiago')$$,
  '23P01', null, 'de día no se cruza con el permiso'
);
select lives_ok(
  $$insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', '1',
      (pg_temp.today() + 1 + time '20:00') at time zone 'America/Santiago',
      (pg_temp.today() + 1 + time '22:00') at time zone 'America/Santiago')$$,
  'desde las 20:00 se puede reservar'
);
select throws_ok($$select pg_temp.permit(2, '1', 1, 2, 'all-day')$$, '23P01', null, 'un permiso no pisa otro horario');

-- * Dos a la vez en el condominio; la administración puede dar uno más.
select lives_ok($$insert into permit select 'otro', pg_temp.permit(2, '2', 5, 9, 'all-day')$$, 'otra casa, el segundo');
select is(
  (select count(*)::int from public.parking_reservations where permit_id is not null), 1, 'día y noche es un solo horario'
);
select pg_temp.act_as(6);
select throws_ok($$select pg_temp.permit(3, '3', 6, 12)$$, '23514', null, 'el tercero no cabe en esas fechas');
select lives_ok($$insert into permit select 'tercera', pg_temp.permit(3, '3', 8, 12)$$, 'sí cuando queda cupo');
select lives_ok($$select public.close_work_permit((select id from permit where name = 'tercera'))$$, 'lo termina antes');
select is(
  (select count(*)::int from public.parking_reservations where permit_id is not null), 0, 'y el estacionamiento queda libre'
);
select lives_ok(
  $$insert into permit select 'tercera-2', pg_temp.permit(3, '3', 8, 12)$$, 'si no alcanzó a empezar, no hay pausa'
);
select lives_ok($$select public.close_work_permit((select id from permit where name = 'tercera-2'))$$, 'también lo termina');
select throws_ok(
  $$select public.close_work_permit((select id from permit where name = 'rita'))$$, '42501', null, 'el de otra casa no'
);
select pg_temp.act_as(5);
select lives_ok($$insert into permit select 'dado', pg_temp.permit(3, '3', 6, 12)$$, 'la administración da un tercero');

-- * Extender y anular: solo la administración.
select pg_temp.act_as(1);
select throws_ok(
  $$select public.extend_work_permit((select id from permit where name = 'rita'), pg_temp.today() + 10)$$,
  '42501', null, 'la casa no extiende el suyo'
);
select throws_ok(
  $$select public.close_work_permit((select id from permit where name = 'rita'), 'Porque sí')$$,
  '42501', null, 'ni lo anula con un motivo'
);
select pg_temp.act_as(5);
select throws_ok(
  $$select public.extend_work_permit((select id from permit where name = 'rita'), pg_temp.today() + 22)$$,
  '23514', null, 'hasta 2 semanas más'
);
select lives_ok(
  $$select public.extend_work_permit((select id from permit where name = 'rita'), pg_temp.today() + 10)$$,
  'la administración lo extiende'
);
select is(
  (select count(*)::int from public.parking_reservations where permit_id = (select id from permit where name = 'rita')),
  10, 'y ocupa 3 días más'
);
select throws_ok(
  $$select public.close_work_permit((select id from permit where name = 'otro'))$$, '42501', null, 'para anular da un motivo'
);
select lives_ok(
  $$select public.close_work_permit((select id from permit where name = 'otro'), 'Llega un evento')$$, 'con motivo, lo anula'
);
reset role;

-- * Los avisos.
select is(pg_temp.notified('work-permit-requested'), 'Admin, Admin, Admin, Admin', 'la administración sabe de cada uno');
select is(pg_temp.notified('work-permit-granted'), 'Tercera Vecina', 'la casa, del que le dieron');
select is(pg_temp.notified('work-permit-extended'), 'Rita Vecina', 'de la extensión');
select is(pg_temp.notified('work-permit-cancelled'), 'Otro Vecino', 'y de la anulación');
select is(
  (select count(*)::int from public.audit_log
   where table_name = 'parking_reservations' and new_data ->> 'permit_id' is not null),
  0, 'la auditoría guarda el permiso, no cada uno de sus días'
);

-- * Pausa de 30 días desde que termina: solo la administración da otro antes.
update public.parking_work_permits set starts_on = pg_temp.today() - 25, ends_on = pg_temp.today() - 17
where id = (select id from permit where name = 'rita');
delete from public.parking_reservations;
set local role authenticated;
select pg_temp.act_as(1);
select throws_ok($$select pg_temp.permit(1, '1', 13, 14)$$, '23514', null, 'a los 30 días aún no');
select lives_ok($$insert into permit select 'rita-2', pg_temp.permit(1, '1', 14, 15)$$, 'a los 31 sí');
select lives_ok($$select public.close_work_permit((select id from permit where name = 'rita-2'))$$, 'lo termina');
select pg_temp.act_as(5);
select lives_ok(
  $$insert into permit select 'rita-3', pg_temp.permit(1, '1', 1, 3, 'all-day')$$, 'la administración lo da antes'
);
select pg_temp.act_as(3);
select lives_ok($$insert into permit select 'otro-2', pg_temp.permit(2, '2', 9, 10)$$, 'la otra casa pide el suyo');
reset role;

-- * Quien deja la vivienda deja de estacionar.
delete from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b3';
select ok(
  (select closed_at is not null from public.parking_work_permits where id = (select id from permit where name = 'otro-2')),
  'su permiso termina'
);
select is(
  (select count(*)::int from public.parking_reservations where permit_id = (select id from permit where name = 'otro-2')),
  0, 'y libera el estacionamiento'
);

-- * Se borran con el plazo de las reservas, sin sumar al resumen de uso.
update public.parking_work_permits set starts_on = pg_temp.today() - 2000, ends_on = pg_temp.today() - 1990
where id = (select id from permit where name = 'rita-3');
update public.parking_reservations set starts_at = now() - interval '2000 days', ends_at = now() - interval '1990 days'
where permit_id = (select id from permit where name = 'rita-3');
select public.purge_old_parking_reservations();
select is(
  (select count(*)::int from public.parking_work_permits where id = (select id from permit where name = 'rita-3')),
  0, 'el permiso vencido se borra'
);
select is(
  (select count(*)::int from public.parking_usage_monthly where community_id = 'test-condo'), 0,
  'y no cuenta como reserva de visitas'
);

select * from finish();
rollback;
