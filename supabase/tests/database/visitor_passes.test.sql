-- * Tests del acceso previo (pgTAP): quién autoriza, quién ve, un solo uso, el día y el aviso de llegada.
begin;
select plan(43);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rita Vecina', 'rita@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Vecino', 'hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Otro Vecino', 'otro@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin', 'admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rita@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'otro@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'America/Santiago')::date;
$$;
create function pg_temp.authorize(p_rut text, p_days integer, p_skip boolean default false) returns uuid language sql as $$
  select public.create_visitor_pass(
    '00000000-0000-0000-0000-0000000000a1', pg_temp.today() + p_days, 'Pedro', 'Soto', p_rut, '', 'BBCC12', p_skip
  );
$$;
create function pg_temp.enter(p_pass uuid, p_rut text, p_unit uuid default '00000000-0000-0000-0000-0000000000a1')
returns void language sql as $$
  insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking, visitor_pass_id)
  values ('test-condo', p_unit, 'visit', 'Pedro', 'Soto', p_rut, 'none', p_pass);
$$;
create temp table pass (name text primary key, id uuid);
grant select, insert on pass to authenticated;

-- * Autorizan solo los titulares de la vivienda, de hoy a 7 días más.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select throws_ok($$select pg_temp.authorize('11111111-1', 0)$$, '42501', null, 'un residente no autoriza');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select throws_ok($$select pg_temp.authorize('11111111-1', 0)$$, '42501', null, 'ni el titular de otra casa');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select throws_ok($$select pg_temp.authorize('11111111-1', 0)$$, '42501', null, 'ni la caseta');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select throws_ok($$select pg_temp.authorize('11111111-1', -1)$$, '23514', null, 'no para un día que pasó');
select throws_ok($$select pg_temp.authorize('11111111-1', 8)$$, '23514', null, 'ni para más de 7 días');
select lives_ok($$insert into pass select 'hoy', pg_temp.authorize('11111111-1', 0)$$, 'la titular autoriza para hoy');
select lives_ok($$insert into pass select 'futura', pg_temp.authorize('11111111-1', 7)$$, 'y para 7 días más');
select lives_ok($$insert into pass select 'callada', pg_temp.authorize('22222222-2', 0, true)$$, 'y pide que no la llamen');
select throws_ok($$select pg_temp.authorize('11111111-1', 0)$$, '23505', null, 'no repite a la misma persona el mismo día');
select throws_ok(
  $$update public.visitor_passes set visit_on = visit_on + 1$$, '42501', null, 'nadie las cambia sin la función'
);

select lives_ok(
  $$select public.create_visitor_pass(
    '00000000-0000-0000-0000-0000000000a1', pg_temp.today() + 6, 'Ana', 'Paz', '11111111-1', '', '', false, '9 1234 5678'
  )$$,
  'el teléfono de la visita es opcional'
);
select is(
  (select phone from public.visitor_passes where first_name = 'Ana'), '9 1234 5678', 'y queda guardado si lo escribe'
);
select is((select count(*)::int from public.visitor_passes where phone is null), 3, 'sin él, queda vacío');
set local role postgres;
delete from public.visitor_passes where first_name = 'Ana';
set local role authenticated;

-- * Quién las ve.
select is((select count(*)::int from public.visitor_passes), 3, 'la titular ve las de su casa');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select is((select count(*)::int from public.visitor_passes), 0, 'el resto de la casa no (puede ser una sorpresa)');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select is((select count(*)::int from public.visitor_passes), 0, 'ni el comité');
select throws_ok(
  $$select public.cancel_visitor_pass((select id from pass where name = 'hoy'))$$, '42501', null, 'ni las anula otra casa'
);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select is((select count(*)::int from public.visitor_passes), 3, 'la caseta las ve todas');

-- * El ingreso la usa una sola vez, con la misma persona, la misma casa y en su día.
select throws_ok(
  $$select pg_temp.enter((select id from pass where name = 'hoy'), '33333333-3')$$, '23514', null, 'otro RUT no la usa'
);
select throws_ok(
  $$select pg_temp.enter((select id from pass where name = 'hoy'), '11111111-1', '00000000-0000-0000-0000-0000000000a2')$$,
  '23514', null, 'ni para otra casa'
);
select throws_ok(
  $$select pg_temp.enter((select id from pass where name = 'futura'), '11111111-1')$$, '23514', null, 'ni antes de su día'
);
select lives_ok($$select pg_temp.enter((select id from pass where name = 'hoy'), '11111111-1')$$, 'en su día, entra');
select throws_ok(
  $$select pg_temp.enter((select id from pass where name = 'hoy'), '11111111-1')$$, '23514', null, 'una sola vez'
);
select lives_ok($$select pg_temp.enter((select id from pass where name = 'callada'), '22222222-2')$$, 'entra sin llamar');
reset role;

-- * El aviso llega solo a quien la autorizó y solo si pidió que no la llamen.
select results_eq(
  $$select person_id, kind, data ->> 'visitorName' from public.notifications where community_id = 'test-condo'$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid, 'pass-arrived', 'Pedro Soto')$$,
  'un solo aviso: el de "no llamar"'
);
select ok(public.is_push_kind('pass-arrived'), 'ese aviso también llega al celular');

-- * Empresas: sin "no llamar", con sus patentes; la administración lo sabe y sirve todo el día.
create function pg_temp.hire(
  p_rut text, p_company text default 'Aires Sur', p_skip boolean default false, p_extra text[] default '{DDFF34}'
) returns uuid language sql as $$
  select public.create_visitor_pass(
    '00000000-0000-0000-0000-0000000000a1', pg_temp.today(), 'Luis', 'Rojas', p_rut, '', 'BBCC12', p_skip, '', p_company, p_extra
  );
$$;
create function pg_temp.enter_company(p_pass uuid, p_rut text, p_plate text) returns void language sql as $$
  insert into public.visitor_entries (
    community_id, unit_id, kind, company, first_name, last_name, rut, plate, parking, visitor_pass_id
  ) values (
    'test-condo', '00000000-0000-0000-0000-0000000000a1', 'contractor', 'Aires Sur', 'Luis', 'Rojas', p_rut, p_plate,
    'street', p_pass
  );
$$;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select throws_ok($$select pg_temp.hire('44444444-4', 'Aires Sur', true)$$, '23514', null, 'y siempre se llama a la casa');
select throws_ok(
  $$select pg_temp.hire('44444444-4', 'Aires Sur', false, '{DDFF34,DDFF35,DDFF36}')$$, '23514', null,
  'como máximo 3 patentes'
);
select throws_ok(
  $$select pg_temp.hire('44444444-4', 'Aires Sur', false, '{dd-34}')$$, '23514', null, 'todas normalizadas'
);
select throws_ok(
  $$select pg_temp.hire('44444444-4', null)$$, '23514', null, 'una visita trae una sola'
);
select lives_ok($$insert into pass select 'empresa', pg_temp.hire('44444444-4')$$, 'la titular autoriza a una empresa');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select throws_ok(
  $$select pg_temp.enter_company((select id from pass where name = 'empresa'), '55555555-5', 'ZZZZ99')$$, '23514', null,
  'otra persona en otro vehículo no la usa'
);
select lives_ok(
  $$select pg_temp.enter_company((select id from pass where name = 'empresa'), '44444444-4', 'BBCC12')$$,
  'entra el encargado'
);
select lives_ok(
  $$select pg_temp.enter_company((select id from pass where name = 'empresa'), '55555555-5', 'DDFF34')$$,
  'y después su otro vehículo, aunque conduzca otra persona'
);
select is(
  (select count(*)::int from public.visitor_entries where company = 'Aires Sur'), 2, 'el registro guarda la empresa'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, company, first_name, last_name, rut, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Aires Sur', 'Luis', 'Rojas', '44444444-4', 'none')$$,
  '23514', null, 'una visita no viene de una empresa'
);
reset role;
select results_eq(
  $$select person_id, data ->> 'company', data ->> 'unitLabel', data ->> 'visitorName', data ->> 'visitOn'
    from public.notifications where community_id = 'test-condo' and kind = 'contractor-authorized'$$,
  $$values ('00000000-0000-0000-0000-0000000000b5'::uuid, 'Aires Sur', 'Casa 1', 'Luis Rojas', pg_temp.today()::text)$$,
  'la administración recibe el aviso'
);
select ok(not public.is_push_kind('contractor-authorized'), 'que no llega al celular');
select is(
  (select count(*)::int from public.notifications where community_id = 'test-condo' and kind = 'pass-arrived'), 1,
  'a la casa no se le avisa la llegada: la caseta la llamó'
);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select throws_ok(
  $$select public.cancel_visitor_pass((select id from pass where name = 'empresa'))$$, '23514', null,
  'ya usada, no se anula'
);
reset role;
delete from public.visitor_entries where company is not null;
delete from public.visitor_passes where company is not null;

-- * Quien deja la casa deja de dar acceso.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b1';
select ok(
  (select cancelled_at is not null from public.visitor_passes where id = (select id from pass where name = 'futura')),
  'al darla de baja, sus autorizaciones por usar se anulan'
);

-- * Borrado por plazo: a los 30 días, solo las que no se usaron.
update public.visitor_passes set visit_on = current_date - 40 where community_id = 'test-condo';
select is(public.purge_old_visitor_passes() >= 1, true, 'se borran las que no se usaron');
select is(
  (select count(*)::int from public.visitor_passes where community_id = 'test-condo'), 2,
  'las usadas quedan lo que dura el registro de visitas'
);

select * from finish();
rollback;
