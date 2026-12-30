-- * Tests de "Vi una mascota suelta" y del recordatorio general (pgTAP): quién avisa, que ni la caseta sepa quién fue,
-- * el máximo diario, qué le llega a cada uno y la limpieza.
begin;
select plan(32);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Dueña Demo Pérez', 'pr-duena@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Demo', 'pr-hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Vecino Demo', 'pr-vecino@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'pr-conserjeria@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'pr-admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'pr-duena@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'pr-hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'pr-vecino@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'pr-conserjeria@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'pr-admin@demo.invalid');
insert into public.pets (id, community_id, unit_id, name, species) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luna', 'dog'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-0000-0000-0000000000%s", "role": "authenticated"}', p_user), true);
$$;
create function pg_temp.report(p_place text) returns uuid language sql security definer as $$
  select id from public.pet_reports where place = p_place;
$$;
create function pg_temp.received(p_person text, p_kind text) returns jsonb language sql security definer as $$
  select coalesce(jsonb_agg(data), '[]') from public.notifications
  where person_id = ('00000000-0000-0000-0000-0000000000' || p_person)::uuid and kind = p_kind;
$$;

set local role authenticated;

-- * Avisa un residente.
select pg_temp.act_as('c4');
select throws_ok($$select public.report_pet('loose', 'dog', 'Plaza')$$, '42501', null, 'la conserjería no se avisa a sí misma');
select pg_temp.act_as('c3');
select lives_ok($$select public.report_pet('waste', 'cat', ' Jardín central ', 'test-condo/avisos/f1.webp', 'test-condo/avisos/f1.thumb.webp')$$, 'un residente avisa, con foto');
select throws_ok($$select public.report_pet('loose', 'dog', 'Plaza', 'test-condo/otra/f1.webp')$$, '22023', null, 'la foto va en su carpeta');
select throws_ok($$select public.report_pet('loose', 'dog', '  ')$$, '23514', null, 'sin el lugar no sirve');
select throws_ok($$select public.report_pet('inventado', 'dog', 'Plaza')$$, '23514', null, 'ni con un tipo que no existe');
select is((select count(*) from public.pet_reports), 0::bigint, 'los vecinos no ven los avisos, ni el suyo');
select throws_ok(
  $$insert into public.pet_reports (community_id, kind, species, place) values ('test-condo', 'loose', 'dog', 'Plaza')$$,
  '42501', null, 'ni escriben directo'
);
select throws_ok($$select public.close_pet_report(pg_temp.report('Jardín central'), 'gone')$$, '42501', null, 'ni los cierran');
select pg_temp.act_as('c1');
select results_eq($$select * from public.recent_pet_reports()$$, $$values ('waste', 'cat')$$, 'otro vecino sabe que ya avisaron, sin el lugar');
select is(pg_temp.received('b1', 'pet-report'), '[]'::jsonb, 'pero no le llega nada');

-- * Lo ve la caseta, sin saber quién fue.
select pg_temp.act_as('c4');
select results_eq($$select kind, species, place from public.pet_reports$$, $$values ('waste', 'cat', 'Jardín central')$$, 'la conserjería ve el aviso');
select throws_ok($$select created_by from public.pet_reports$$, '42501', null, 'pero no quién lo envió');
select is(
  pg_temp.received('b4', 'pet-report'),
  '[{"place": "Jardín central", "species": "cat", "reportKind": "waste"}]'::jsonb,
  'y su notificación tampoco lo dice'
);
select is((select count(*) from public.audit_log where table_name = 'pet_reports'), 0::bigint, 'ni la auditoría, que no puede leer');
select throws_ok($$select public.close_pet_report(pg_temp.report('Jardín central'), 'expired')$$, '22023', null, 'no se cierra con cualquier motivo');
select lives_ok($$select public.close_pet_report(pg_temp.report('Jardín central'), 'notified')$$, 'lo cierra al avisar a la casa');
select throws_ok($$select public.close_pet_report(pg_temp.report('Jardín central'), 'gone')$$, 'P0002', null, 'una sola vez');
select is(pg_temp.received('b3', 'pet-report-reviewed'), '[{"outcome": "notified"}]'::jsonb, 'quien avisó sabe qué se hizo, no de quién es');

-- * Fotos.
reset role;
insert into storage.objects (bucket_id, name, owner_id) values ('pets', 'test-condo/avisos/f1.webp', '00000000-0000-0000-0000-0000000000c3');
set local role authenticated;
select pg_temp.act_as('c4');
select is((select count(*) from storage.objects where name = 'test-condo/avisos/f1.webp'), 1::bigint, 'la conserjería ve la foto');
select pg_temp.act_as('c1');
select is((select count(*) from storage.objects where name = 'test-condo/avisos/f1.webp'), 0::bigint, 'otro vecino no');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('pets', 'test-condo/avisos/f2.webp')$$, 'un vecino sube la foto de su aviso');

-- * Máximo diario.
select pg_temp.act_as('c3');
select lives_ok($$select public.report_pet('loose', 'dog', 'Lugar ' || n) from generate_series(1, 4) n$$, 'hasta 5 al día');
select throws_ok($$select public.report_pet('loose', 'dog', 'Uno más')$$, '22023', null, 'el sexto no');

-- * Recordatorio general.
select throws_ok($$select public.send_pet_reminder('cat')$$, '42501', null, 'un vecino no envía recordatorios');
select pg_temp.act_as('c4');
select throws_ok($$select public.send_pet_reminder('cat')$$, '42501', null, 'la conserjería tampoco');
select pg_temp.act_as('c5');
select is(public.send_pet_reminder('cat'), 1, 'la administración avisa a las casas con gatos');
select throws_ok($$select public.send_pet_reminder('cat')$$, '22023', null, 'una vez por semana');
select is(
  array[pg_temp.received('b1', 'pet-reminder'), pg_temp.received('b2', 'pet-reminder'), pg_temp.received('b3', 'pet-reminder')],
  array['[{"species": "cat"}]', '[{"species": "cat"}]', '[]']::jsonb[],
  'le llega a toda la casa y no a quien no tiene gatos'
);

-- * Limpieza.
reset role;
alter table public.pet_reports disable trigger pet_reports_audit_fields;
update public.pet_reports set created_at = now() - interval '8 days' where place = 'Lugar 1';
update public.pet_reports set created_at = now() - interval '31 days' where place = 'Jardín central';
update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'pets';
select is(public.expire_pet_reports(), 1, 'a la semana se cierra solo');
select ok(
  not exists (select 1 from public.orphan_photo_files() where name = 'test-condo/avisos/f1.webp'),
  'la foto de un aviso guardado no es un resto'
);
select is(public.purge_old_pet_reports(), 1, 'a los 30 días se borra');
select ok(
  exists (select 1 from public.orphan_photo_files() where name = 'test-condo/avisos/f1.webp'),
  'y su foto la barre el cron'
);

select * from finish();
rollback;
