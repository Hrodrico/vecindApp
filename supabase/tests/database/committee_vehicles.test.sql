-- * Tests de patentes por el comité (pgTAP): solo si la administración lo habilita, y sin datos personales.
begin;
select plan(13);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, rut, phone, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana María Pérez Soto', 'ana@demo.invalid', '11111111-1', '+56 9 1111 1111', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Demo', 'carla@demo.invalid', null, null, 'committee'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', null, null, 'admin');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner');
insert into public.vehicles (community_id, unit_id, plate) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'BBCC12');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c2', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid');

select is(public.short_name('Ana María Pérez Soto'), 'Ana Pérez', 'nombre corto con 4 palabras');
select is(public.short_name('Juan Soto Díaz'), 'Juan Soto', 'con 3 palabras');

set local role authenticated;

-- * Comité sin la sección encendida: solo ve las patentes de su vivienda, sin nombres de otros.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select is((select count(*) from public.vehicles)::int, 0, 'sin habilitar, el comité no ve patentes de otras viviendas');
select is_empty($$select * from public.unit_short_names()$$, 'ni los nombres');
select throws_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'DDFF34')$$,
  '42501', null, 'ni agrega patentes a otra vivienda'
);
select throws_ok(
  $$select public.set_toggle_enabled('committeeVehicles', true)$$,
  '42501', null, 'ni se habilita a sí mismo'
);

-- * La administración lo habilita.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok($$select public.set_toggle_enabled('committeeVehicles', true)$$, 'la administración lo habilita');

-- * Comité habilitado.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select is((select count(*) from public.vehicles)::int, 1, 've las patentes de todas las viviendas');
select results_eq(
  $$select short_name from public.unit_short_names() where unit_id = '00000000-0000-0000-0000-0000000000a1'$$,
  $$values ('Ana Pérez')$$,
  'y solo el nombre corto de quienes viven en cada una'
);
select is((select count(*) from public.people)::int, 1, 'sigue sin leer people (solo su propia fila)');
select lives_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'DDFF34')$$,
  'agrega una patente a otra vivienda'
);
delete from public.vehicles where plate = 'BBCC12';
select is((select count(*) from public.vehicles where plate = 'BBCC12')::int, 0, 'y quita otra');

-- * Al apagarlo, deja de ver.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select public.set_toggle_enabled('committeeVehicles', false);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select is((select count(*) from public.vehicles)::int, 0, 'apagado, el comité vuelve a no ver patentes ajenas');

select * from finish();
rollback;
