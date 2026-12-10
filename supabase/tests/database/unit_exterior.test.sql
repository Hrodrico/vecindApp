-- * Tests de la casa exterior (pgTAP): la marca la administración; un vecino la lee, pero no la cambia.
begin;
select plan(4);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Demo', 'ext-vecina@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Administración Demo', 'ext-admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ext-vecina@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'ext-admin@demo.invalid');

select is(
  (select exterior from public.units where id = '00000000-0000-0000-0000-0000000000a1'),
  false,
  'una vivienda parte como interior'
);

set local role authenticated;

-- * Un vecino no cambia la ubicación: RLS no le deja actualizar ninguna fila.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
update public.units set exterior = true where id = '00000000-0000-0000-0000-0000000000a1';
select is(
  (select exterior from public.units where id = '00000000-0000-0000-0000-0000000000a1'),
  false,
  'un vecino no marca su casa como exterior'
);

-- * La administración sí.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
update public.units set exterior = true where id = '00000000-0000-0000-0000-0000000000a1';
select is(
  (select exterior from public.units where id = '00000000-0000-0000-0000-0000000000a1'),
  true,
  'la administración marca una casa como exterior'
);

-- * Y el vecino lo lee (el censo lo usa para filtrar).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is(
  (select exterior from public.units where id = '00000000-0000-0000-0000-0000000000a1'),
  true,
  'un vecino ve si su casa es exterior'
);

select * from finish();
rollback;
