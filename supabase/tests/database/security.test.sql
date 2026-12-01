-- * Tests de seguridad (pgTAP): un vecino no crea datos que solo gestiona la administración.
begin;
select plan(8);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);

select throws_ok(
  $$insert into public.people (community_id, full_name, email) values ('test-condo', 'Intruso', 'intruso@demo.invalid')$$,
  '42501', null, 'una vecina no habilita correos (no crea personas)'
);
select throws_ok(
  $$insert into public.units (community_id, code, label) values ('test-condo', 'casa-99', 'Casa 99')$$,
  '42501', null, 'ni crea viviendas'
);
select throws_ok(
  $$insert into public.unit_members (community_id, unit_id, person_id, relation)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'owner')$$,
  '42501', null, 'ni se agrega a otra vivienda'
);
select throws_ok(
  $$insert into public.parking_spots (community_id, id, label) values ('test-condo', '99', 'Estacionamiento 99')$$,
  '42501', null, 'ni crea estacionamientos'
);
select throws_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'ABCD12')$$,
  '42501', null, 'ni patentes de otra vivienda'
);
select lives_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'ABCD12')$$,
  'pero sí las de su vivienda'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.people (community_id, full_name, email) values ('test-condo', 'Nuevo Vecino', 'nuevo@demo.invalid')$$,
  'la administración habilita correos'
);
select lives_ok(
  $$insert into public.units (community_id, code, label) values ('test-condo', 'casa-3', 'Casa 3')$$,
  'y crea viviendas'
);

select * from finish();
rollback;
