-- * Tests de acceso a la auditoría (pgTAP): solo el super administrador la lee.
begin;
select plan(4);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Super Demo', 'super@demo.invalid', 'superadmin'),
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Comité Demo', 'comite@demo.invalid', 'committee');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'super@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c7', 'comite@demo.invalid');

set local role authenticated;

-- * Administración borra una patente: queda en la auditoría, pero ella no la lee.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'BBCC12');
delete from public.vehicles where plate = 'BBCC12';
select is((select count(*) from public.audit_log)::int, 0, 'administración ya no lee la auditoría');

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c7", "role": "authenticated"}', true);
select is((select count(*) from public.audit_log)::int, 0, 'ni el comité');

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}', true);
select is(
  (select count(*) from public.audit_log where table_name = 'vehicles' and action = 'DELETE'
   and actor_person_id = '00000000-0000-0000-0000-0000000000b5')::int,
  1,
  'el super administrador ve quién borró la patente'
);

reset role;
-- * El vínculo de la cuenta al primer ingreso no ensucia la auditoría.
insert into public.people (id, community_id, full_name, email) values
  ('00000000-0000-0000-0000-0000000000b8', 'test-condo', 'Vecina Nueva', 'nueva@demo.invalid');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c8', 'nueva@demo.invalid');
select is(
  (select count(*) from public.audit_log where table_name = 'people' and action = 'UPDATE'
   and record_id = '00000000-0000-0000-0000-0000000000b8')::int,
  0,
  'vincular la cuenta al primer ingreso no se registra como edición'
);

select * from finish();
rollback;
