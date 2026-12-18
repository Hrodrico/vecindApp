-- * Tests de los permisos del comité (solo sus responsables y lo que encendió la administración) y del plan.
begin;
select plan(43);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role, committee_responsible) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Vecina', 'cp-ana@demo.invalid', 'resident', false),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Presidenta', 'cp-carla@demo.invalid', 'committee', true),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Pedro Integrante', 'cp-pedro@demo.invalid', 'committee', false),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Admin Demo', 'cp-admin@demo.invalid', 'admin', false),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Super Demo', 'cp-super@demo.invalid', 'superadmin', false);
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into public.maintenance_requests (id, community_id, title, description, category, scope, unit_id, reporter_id) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', 'Filtración', 'En el baño', 'other', 'unit',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');
insert into public.pets (community_id, unit_id, name, species) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luna', 'dog');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c2', 'cp-carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'cp-pedro@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'cp-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'cp-super@demo.invalid');

create function pg_temp.login(p_last text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-0000-0000-0000000000%s", "role": "authenticated"}', p_last), true);
$$;

set local role authenticated;

-- * Una publicación de la administración (el autor sale de la sesión).
select pg_temp.login('c4');
insert into public.wall_posts (community_id, title, body, published_at) values ('test-condo', 'Aviso', 'Hola', now());

-- * ---------- Un integrante que no es responsable usa la app como vecino ----------
select pg_temp.login('c3');
select is((select count(*) from public.maintenance_requests)::int, 0, 'sin ser responsable, no ve la solicitud de otra vivienda');
select is((select count(*) from public.pets)::int, 0, 'ni el censo de mascotas');
select throws_ok(
  $$insert into public.wall_posts (community_id, title, body) values ('test-condo', 'Hola', 'Texto')$$,
  '42501', null, 'ni publica en el muro'
);
delete from public.wall_posts;
select is((select count(*) from public.wall_posts)::int, 1, 'ni borra lo de otros');
select ok(public.has_any_role('{committee}'), 'aunque sigue teniendo el perfil del comité');
update public.people set committee_responsible = true where id = '00000000-0000-0000-0000-0000000000b3';
select ok(not public.committee_can('committeeWall'), 'y no se marca responsable a sí mismo');

-- * ---------- La responsable, con lo que siempre tuvo el comité ----------
select pg_temp.login('c2');
select is((select count(*) from public.maintenance_requests)::int, 1, 'la responsable ve las solicitudes de las viviendas');
select is((select count(*) from public.pets)::int, 1, 'y el censo de mascotas');
select lives_ok(
  $$insert into public.wall_posts (community_id, title, body) values ('test-condo', 'Reunión', 'Texto')$$,
  'publica en el muro'
);
select is((select count(*) from public.parking_usage_monthly)::int, 0, 'no lee el resumen de uso por vivienda');
select throws_ok($$select public.set_toggle_enabled('wall', false)$$, '42501', null, 'los módulos parten sin permiso');
select throws_ok($$select public.set_committee_email('comite@demo.invalid')$$, '42501', null, 'ni cambia el correo del comité');

-- * Cada permiso se apaga por separado.
select throws_ok($$select public.set_toggle_enabled('committeeWall', true)$$, '42501', null, 'no maneja sus propios permisos');
select pg_temp.login('c4');
select lives_ok($$select public.set_toggle_enabled('committeeMaintenance', false)$$, 'la administración apaga las solicitudes');
select lives_ok($$select public.set_toggle_enabled('committeePets', false)$$, 'y el censo');
select lives_ok($$select public.set_toggle_enabled('committeeModules', true)$$, 'y le da los módulos');
select pg_temp.login('c2');
select is((select count(*) from public.maintenance_requests)::int, 0, 'la responsable deja de ver las solicitudes ajenas');
select is((select count(*) from public.pets)::int, 0, 'y las mascotas');
select ok(public.can_moderate_wall(), 'pero sigue con el muro');
select lives_ok($$select public.set_toggle_enabled('communityInfo', false)$$, 'y ahora apaga secciones');
select throws_ok(
  $$select public.set_toggle_enabled('parkingWorkPermit', false)$$, '42501', null, 'salvo las que decide la administración'
);
select throws_ok($$select public.set_toggle_enabled('intercom', true)$$, '42501', null, 'como el citófono');
select pg_temp.login('c3');
select throws_ok(
  $$select public.set_toggle_enabled('communityInfo', true)$$, '42501', null, 'el que no es responsable, no'
);

-- * ---------- La administración elige a los responsables ----------
select pg_temp.login('c4');
update public.people set committee_responsible = true where id = '00000000-0000-0000-0000-0000000000b3';
select is(
  (select committee_responsible from public.people where id = '00000000-0000-0000-0000-0000000000b3'),
  true, 'la administración marca a un responsable'
);
update public.people set role = 'resident' where id = '00000000-0000-0000-0000-0000000000b3';
select is(
  (select committee_responsible from public.people where id = '00000000-0000-0000-0000-0000000000b3'),
  false, 'quien deja el comité deja de ser responsable'
);

-- * ---------- Plan ----------
select throws_ok($$select public.set_plan_toggle('wall', false)$$, '42501', null, 'la administración no cambia el plan');
select throws_ok(
  $$update public.community_settings set plan_toggles = '{}'$$, '42501', null, 'ni escribiendo la fila directamente'
);
select pg_temp.login('c5');
select throws_ok($$select public.set_plan_toggle('emailNotices', false)$$, '22023', null, 'solo lo que se contrata aparte');
select lives_ok($$select public.set_plan_toggle('wall', false)$$, 'el super administrador quita el muro');
select is(
  (select 'wall' = any (disabled_toggles) from public.community_settings), true, 'y queda apagado'
);
select pg_temp.login('c4');
select throws_ok($$select public.set_toggle_enabled('wall', true)$$, '42501', null, 'la administración no lo enciende');
select throws_ok(
  $$update public.community_settings set disabled_toggles = '{}'$$, '42501', null, 'ni editando la fila directamente'
);
select is(
  (select 'wall' = any (disabled_toggles) from public.community_settings), true, 'ni escribiendo la fila directamente'
);
select pg_temp.login('c2');
select ok(not public.can_moderate_wall(), 'el permiso del comité sobre ese módulo tampoco vale');
select pg_temp.login('c5');
select lives_ok($$select public.set_plan_toggle('wall', true)$$, 'lo contrata de nuevo');
select is(
  (select 'wall' = any (disabled_toggles) from public.community_settings), true, 'y sigue apagado hasta que lo enciendan'
);
select pg_temp.login('c4');
select lives_ok($$select public.set_toggle_enabled('wall', true)$$, 'ahora la administración lo enciende');
select is((select 'wall' = any (disabled_toggles) from public.community_settings), false, 'y queda encendido');

-- * ---------- Aviso a quien nombran responsable ----------
select pg_temp.login('c4');
update public.people set role = 'committee' where id = '00000000-0000-0000-0000-0000000000b3';
update public.people set committee_responsible = true where id = '00000000-0000-0000-0000-0000000000b3';
select pg_temp.login('c3');
select is((select count(*) from public.notifications where kind = 'committee-responsible')::int, 1, 'al nuevo responsable le llega el aviso');
select pg_temp.login('c4');
select is((select count(*) from public.notifications where kind = 'committee-responsible')::int, 0, 'y a nadie más');
update public.people set committee_responsible = false where id = '00000000-0000-0000-0000-0000000000b3';
select pg_temp.login('c3');
select is((select count(*) from public.notifications where kind = 'committee-responsible')::int, 0, 'si lo quitan, el aviso se borra');
select pg_temp.login('c4');
update public.people set committee_responsible = true where id = '00000000-0000-0000-0000-0000000000b3';
update public.people set role = 'resident' where id = '00000000-0000-0000-0000-0000000000b3';
select pg_temp.login('c3');
select is((select count(*) from public.notifications where kind = 'committee-responsible')::int, 0, 'también si deja el comité');

-- * Ninguna política nombra al comité por su perfil: todas preguntan por el permiso.
reset role;
select is(
  (select count(*) from pg_policies
   where coalesce(qual, '') || coalesce(with_check, '') ~ 'has_any_role\(''\{[a-z,]*committee')::int,
  0, 'las políticas no nombran al perfil del comité'
);

select * from finish();
rollback;
