-- * Tests del libro de novedades (pgTAP): quién escribe y quién lee, el aviso de un reclamo, la respuesta,
-- * corregir solo en el turno dejando la versión anterior, el permiso del comité y el borrado por plazo.
begin;
select plan(24);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'lib-uno@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Comité Demo', 'lib-comite@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'lib-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'lib-admin@demo.invalid', 'admin');
update public.people set committee_responsible = true where id = '00000000-0000-0000-0000-0000000000b3';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'lib-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'lib-comite@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'lib-caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'lib-admin@demo.invalid');
delete from public.notifications where community_id = 'test-condo';

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;
create temp table made (name text primary key, id uuid);
grant all on made to authenticated;
create function pg_temp.of(p_name text) returns uuid language sql as $$ select id from made where name = p_name $$;

set local role authenticated;

-- * Quién escribe.
select pg_temp.login('1');
select throws_ok(
  $$select public.add_logbook_entry('novelty', now(), 'x', '', null)$$, '42501', null, 'un vecino no escribe en el libro'
);
select pg_temp.login('5');
select throws_ok(
  $$select public.add_logbook_entry('novelty', now(), 'x', '', null)$$, '42501', null, 'la administración tampoco'
);

select pg_temp.login('4');
select lives_ok(
  $$insert into made values ('cctv', public.add_logbook_entry('novelty', now(), 'Monitoreo de CCTV sin observaciones', '', null))$$,
  'la caseta anota una novedad'
);
select is(
  (select author_role::text from public.logbook_entries where id = pg_temp.of('cctv')), 'concierge',
  'el perfil sale de la sesión'
);
select throws_ok(
  $$select public.add_logbook_entry('novelty', now(), 'x', '', '00000000-0000-0000-0000-0000000000a1')$$,
  '22023', null, 'una novedad no nombra una vivienda'
);
select throws_ok(
  $$select public.add_logbook_entry('novelty', now() - interval '2 days', 'x', '', null)$$,
  '22023', null, 'ni se anota algo de hace días'
);
select lives_ok(
  $$insert into made values ('ruido', public.add_logbook_entry('complaint', now(), 'Ruidos molestos', 'Pasada la medianoche', '00000000-0000-0000-0000-0000000000a1'))$$,
  'y un reclamo con su vivienda'
);
select is((select status from public.logbook_entries where id = pg_temp.of('ruido')), 'open', 'que parte abierto');

reset role;
select results_eq(
  $$select person_id from public.notifications where kind = 'logbook-complaint'$$,
  $$values ('00000000-0000-0000-0000-0000000000b5'::uuid)$$,
  'el reclamo avisa a la administración; al comité, solo si está habilitado'
);
set local role authenticated;

-- * Quién lee.
select pg_temp.login('1');
select is_empty($$select 1 from public.logbook_entries$$, 'un vecino nunca lo lee');
select pg_temp.login('3');
select is_empty($$select 1 from public.logbook_entries$$, 'el comité parte sin permiso');
reset role;
update public.community_settings set enabled_toggles = enabled_toggles || '{committeeLogbook}'
where community_id = 'test-condo';
set local role authenticated;
select pg_temp.login('3');
select results_eq(
  $$select count(*)::integer from public.logbook_entries$$, $$values (2)$$, 'el responsable habilitado lo lee'
);
reset role;
insert into public.concierges (id, community_id, rut, first_name, last_name, status)
values ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '111111111', 'Ana', 'Soto', 'approved');
set local role authenticated;
select results_eq(
  $$select name from public.concierge_names()$$, $$values ('Ana Soto')$$,
  'y ve el nombre del conserje que firma cada registro'
);
select pg_temp.login('1');
select is_empty($$select 1 from public.concierge_names()$$, 'un vecino no ve los nombres de los conserjes');
select pg_temp.login('3');

-- * Responder.
select pg_temp.login('4');
select throws_ok(
  $$select public.answer_logbook_complaint(pg_temp.of('ruido'), 'x', true)$$, '42501', null, 'la caseta no responde'
);
select pg_temp.login('5');
select lives_ok(
  $$select public.answer_logbook_complaint(pg_temp.of('ruido'), 'Se habló con la casa.', true)$$,
  'la administración responde y lo cierra'
);
select results_eq(
  $$select status, response, responder_role::text from public.logbook_entries where id = pg_temp.of('ruido')$$,
  $$values ('closed', 'Se habló con la casa.', 'admin')$$,
  'queda cerrado con su respuesta'
);
reset role;
select is_empty($$select 1 from public.notifications where kind = 'logbook-complaint'$$, 'y su aviso ya no espera');
set local role authenticated;

-- * Corregir.
select pg_temp.login('5');
select throws_ok(
  $$select public.correct_logbook_entry(pg_temp.of('cctv'), 'x', '', null)$$, '42501', null,
  'solo quien lo escribió lo corrige'
);
select pg_temp.login('4');
select lives_ok(
  $$select public.correct_logbook_entry(pg_temp.of('cctv'), 'Monitoreo de CCTV: cámara 3 sin imagen', '', null)$$,
  'quien lo escribió lo corrige en su turno'
);
select results_eq(
  $$select activity from public.logbook_entry_versions where entry_id = pg_temp.of('cctv')$$,
  $$values ('Monitoreo de CCTV sin observaciones')$$,
  'y queda lo que decía antes'
);
reset role;
-- * El trigger de auditoría no deja cambiar created_at.
alter table public.logbook_entries disable trigger logbook_entries_audit_fields;
update public.logbook_entries set created_at = now() - interval '2 days' where id = pg_temp.of('cctv');
set local role authenticated;
select pg_temp.login('4');
select throws_ok(
  $$select public.correct_logbook_entry(pg_temp.of('cctv'), 'otra cosa', '', null)$$, '42501', null,
  'pasado el turno ya no se corrige'
);

-- * Apagado, nadie lo lee.
reset role;
update public.community_settings set disabled_toggles = disabled_toggles || '{logbook}' where community_id = 'test-condo';
set local role authenticated;
select pg_temp.login('4');
select is_empty($$select 1 from public.logbook_entries$$, 'con el módulo apagado no se lee');

-- * Plazo.
reset role;
update public.logbook_entries set occurred_at = now() - interval '25 months' where id = pg_temp.of('cctv');
select is(public.purge_old_logbook(), 1, 'borra lo que pasó su plazo (24 meses por defecto)');

select * from finish();
rollback;
