-- * Tests de mantención (pgTAP): quién reporta, quién ve (comunes y de vivienda), quién gestiona y el costo.
begin;
select plan(14);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'beto@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Andrés Demo', 'andres@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'owner_spouse'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'andres@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'conserje@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'carla@demo.invalid');

set local role authenticated;

-- * Ana (Casa 1) reporta una común y una de su casa; no puede reportar por otra casa.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.maintenance_requests (id, community_id, title, category, scope, reporter_id)
    values ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Luminaria quemada', 'lighting', 'common',
            '00000000-0000-0000-0000-0000000000b2')$$,
  'una vecina reporta un problema común'
);
select lives_ok(
  $$insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id)
    values ('00000000-0000-0000-0000-0000000000e2', 'test-condo', 'Filtración en el muro', 'water', 'unit',
            '00000000-0000-0000-0000-0000000000a1')$$,
  'y uno de su vivienda'
);
select throws_ok(
  $$insert into public.maintenance_requests (community_id, title, category, scope, unit_id)
    values ('test-condo', 'Ajeno', 'other', 'unit', '00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'pero no a nombre de otra vivienda'
);
reset role;
select is(
  (select reporter_id::text from public.maintenance_requests where id = '00000000-0000-0000-0000-0000000000e1'),
  '00000000-0000-0000-0000-0000000000b1',
  'quien reporta sale de la sesión y no se puede suplantar'
);
set local role authenticated;

-- * Andrés (su cónyuge, misma casa) ve las dos; Beto (Casa 2) solo la común.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select is((select count(*) from public.maintenance_requests)::int, 2, 'la vivienda ve sus solicitudes y las comunes');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select is((select count(*) from public.maintenance_requests)::int, 1, 'otro vecino ve solo las comunes');
update public.maintenance_requests set status = 'resolved' where id = '00000000-0000-0000-0000-0000000000e1';
select throws_ok(
  $$select public.change_maintenance_status('00000000-0000-0000-0000-0000000000e1', 'resolved')$$,
  '42501', null, 'un vecino no gestiona solicitudes'
);

-- * Conserjería reporta por la Casa 2 y la sigue viendo (la reportó), pero no ve la de la Casa 1.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id)
    values ('00000000-0000-0000-0000-0000000000e3', 'test-condo', 'Reja suelta', 'gates', 'unit',
            '00000000-0000-0000-0000-0000000000a2')$$,
  'conserjería reporta por una vivienda'
);
select is((select count(*) from public.maintenance_requests)::int, 2, 'y ve la común y la que reportó');

-- * Carla (comité) ve todas y resuelve una con proveedor y costo.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select is((select count(*) from public.maintenance_requests)::int, 3, 'el comité ve todas');
select lives_ok(
  $$select public.change_maintenance_status('00000000-0000-0000-0000-0000000000e1', 'resolved', 'Se cambió la ampolleta',
    'Eléctrico Demo', 'Eléctrico Demo', 25000)$$,
  'el comité la resuelve con proveedor y costo'
);
select is(
  (select array[status::text, assignee, (resolved_at is not null)::text] from public.maintenance_requests
   where id = '00000000-0000-0000-0000-0000000000e1'),
  array['resolved', 'Eléctrico Demo', 'true'],
  'queda resuelta, con responsable y fecha'
);

-- * Ana ve el historial de su solicitud, pero no el costo.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is(
  (select array[status::text, note, author_name] from public.maintenance_updates where request_id = '00000000-0000-0000-0000-0000000000e1'),
  array['resolved', 'Se cambió la ampolleta', 'Carla Demo'],
  'quien reportó ve el avance con su nota'
);
select is((select count(*) from public.maintenance_costs)::int, 0, 'pero no el proveedor ni el costo');

select * from finish();
rollback;
