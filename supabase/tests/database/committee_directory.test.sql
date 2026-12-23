-- * Tests del comité en el directorio (pgTAP): sale de las personas con el perfil Comité, con su cargo, y el
-- * celular solo si la persona lo permite. Nadie escribe integrantes a mano en el grupo del comité.
begin;
select plan(11);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, phone, role, committee_position) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana María Pérez Soto', 'cd-ana@demo.invalid', '9 0000 0001', 'committee', 'president:f'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Rojas', 'cd-beto@demo.invalid', '9 0000 0002', 'committee', null),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Vecino Demo', 'cd-vecino@demo.invalid', '9 0000 0003', 'resident', null),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Administración Demo', 'cd-adm@demo.invalid', null, 'admin', null);
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'other');
insert into public.directory_groups (id, community_id, key, title) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'committee', 'Comité'),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', 'administration', 'Administración');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'cd-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'cd-vecino@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'cd-adm@demo.invalid');

select throws_ok(
  $$update public.people set committee_position = 'Presidenta' where id = '00000000-0000-0000-0000-0000000000b2'$$,
  '23514', null, 'el cargo se guarda como id de la config, no como texto libre'
);

set local role authenticated;

-- * Un vecino ve al comité con nombre corto, cargo y vivienda; sin celular mientras no lo permitan.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select results_eq(
  $$select name, committee_position, unit_label, phone from public.committee_directory() order by name$$,
  $$values ('Ana Pérez', 'president:f', 'Casa 1', null::text), ('Beto Rojas', null, 'Casa 2', null)$$,
  'el vecino ve al comité sin celulares'
);
select results_eq(
  $$with changed as (
      update public.people set committee_position = 'advisor' where id = '00000000-0000-0000-0000-0000000000b2' returning 1
    ) select count(*)::int from changed$$,
  $$values (0)$$,
  'un vecino no cambia el cargo de nadie'
);
select throws_ok(
  $$insert into public.directory_contacts (community_id, group_id, name)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'Alguien')$$,
  null, null, 'nadie escribe integrantes a mano en el grupo del comité'
);

-- * La integrante del comité muestra su celular; solo cambia el suyo.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok($$select public.set_own_directory_phone(true)$$, 'muestra su celular en el directorio');
select is(
  (select phone from public.committee_directory() where name = 'Ana Pérez'),
  '9 0000 0001',
  'su celular sale en el directorio'
);
select is(
  (select phone from public.committee_directory() where name = 'Beto Rojas'),
  null,
  'el de otro integrante sigue oculto'
);

-- * La administración elige los cargos y agrega contactos a otros grupos.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select results_eq(
  $$with changed as (
      update public.people set committee_position = 'advisor' where id = '00000000-0000-0000-0000-0000000000b2' returning 1
    ) select count(*)::int from changed$$,
  $$values (1)$$,
  'la administración elige el cargo'
);
select throws_ok(
  $$insert into public.directory_contacts (community_id, group_id, name)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'Alguien')$$,
  '22023', null, 'ni la administración escribe integrantes a mano en el comité'
);
select lives_ok(
  $$insert into public.directory_contacts (community_id, group_id, name)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e2', 'Gerencia')$$,
  'los demás grupos siguen con contactos a mano'
);

reset role;

-- * Quien deja el comité pierde su cargo y sale del directorio.
update public.people set role = 'resident' where id = '00000000-0000-0000-0000-0000000000b2';
select is(
  (select committee_position from public.people where id = '00000000-0000-0000-0000-0000000000b2'),
  null,
  'quien deja el comité pierde su cargo'
);

select * from finish();
rollback;
