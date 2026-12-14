-- * Tests del certificado de residencia (pgTAP): cada uno ve solo a las personas de su vivienda.
begin;
select plan(6);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, rut, role, active) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', '11111111-1', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Andrés Demo', 'andres@demo.invalid', '22222222-2', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Antigua Demo', 'antigua@demo.invalid', null, 'resident', false),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'beto@demo.invalid', '33333333-3', 'resident', true);
update public.community_settings set enabled_toggles = array_append(enabled_toggles, 'committeeModules');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'owner_spouse'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'carla@demo.invalid');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);

select results_eq(
  $$select full_name, rut from public.unit_household('00000000-0000-0000-0000-0000000000a1')$$,
  $$values ('Ana Demo', '11111111-1'), ('Andrés Demo', '22222222-2')$$,
  'Ana ve a las personas activas de su vivienda con su RUT'
);
select is_empty(
  $$select * from public.unit_household('00000000-0000-0000-0000-0000000000a2')$$,
  'pero no las de otra vivienda'
);
select is((select count(*) from public.people)::int, 1, 'y sigue sin poder leer people directamente (solo su fila)');


-- * Correo del comité: lo cambia la gestión, no un vecino.
select throws_ok(
  $$select public.set_committee_email('comite@demo.invalid')$$,
  '42501', null, 'un vecino no cambia el correo del comité'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok($$select public.set_committee_email('comite@demo.invalid')$$, 'el comité sí');
select is(
  (select email from public.directory_groups where community_id = 'test-condo' and key = 'committee'),
  'comite@demo.invalid',
  'y queda en el grupo del comité del directorio (lo crea si no existe)'
);

select * from finish();
rollback;
