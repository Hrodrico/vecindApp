-- * Tests de la mantención de vecinos (pgTAP): perfiles protegidos, baja, cambio de correo y mudanza.
begin;
select plan(16);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-77', 'Casa 77'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-14', 'Casa 14');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Super Demo', 'super@demo.invalid', 'superadmin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'tenant');
insert into public.vehicles (id, community_id, unit_id, plate) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'BBCC12'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'AB1234');
insert into public.pets (id, community_id, unit_id, name, species) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat'),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Rocco', 'dog');
insert into public.pet_notices (community_id, pet_id, reason, closed_at, outcome) values
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'waste', now(), 'resolved');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'super@demo.invalid');

set local role authenticated;

-- * Como administración.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok(
  $$update public.people set role = 'committee' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'administración da un perfil de vecino (comité)'
);
select throws_ok(
  $$update public.people set role = 'superadmin' where id = '00000000-0000-0000-0000-0000000000b5'$$,
  '42501', null, 'pero no se sube a super administrador'
);
select throws_ok(
  $$update public.people set role = 'admin' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'ni da perfiles de personal'
);
select throws_ok(
  $$update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b6'$$,
  '42501', null, 'ni da de baja al super administrador'
);
select throws_ok(
  $$update public.people set phone = '+56 9 0000 0000' where id = '00000000-0000-0000-0000-0000000000b4'$$,
  '42501', null, 'ni toca la cuenta de conserjería'
);
select throws_ok(
  $$update public.people set active = false where id = '00000000-0000-0000-0000-0000000000b5'$$,
  '42501', null, 'ni se da de baja a sí misma'
);

-- * Mudanza de la Casa 77 a la 14 con una de sus patentes, pasando de arrendataria a propietaria.
select lives_ok(
  $$select public.move_person('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1',
    '00000000-0000-0000-0000-0000000000a2', array['00000000-0000-0000-0000-0000000000d1']::uuid[], 'owner', '{}',
    array['00000000-0000-0000-0000-0000000000e1']::uuid[])$$,
  'administración muda a una vecina'
);
select is(
  (select array[unit_id::text, relation::text] from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b1'),
  array['00000000-0000-0000-0000-0000000000a2', 'owner'],
  'queda en la nueva vivienda con su nueva relación'
);
select is(
  (select array_agg(plate order by plate) from public.vehicles where unit_id = '00000000-0000-0000-0000-0000000000a2'),
  array['BBCC12'],
  'y se lleva solo la patente elegida'
);
select is(
  (select array_agg(p.name || ' ' || count_notices) from (
    select pet.name, (select count(*) from public.pet_notices n where n.pet_id = pet.id) as count_notices
    from public.pets pet where pet.unit_id = '00000000-0000-0000-0000-0000000000a2'
  ) p),
  array['Michi 1'],
  'y solo la mascota elegida, con sus avisos anteriores'
);
select throws_ok(
  $$update public.pets set unit_id = '00000000-0000-0000-0000-0000000000a2'
    where id = '00000000-0000-0000-0000-0000000000e2'$$,
  '42501', null, 'la vivienda de una mascota no se edita directo'
);

-- * Cambiar el correo corta el vínculo con la cuenta anterior.
update public.people set email = 'ana.nueva@demo.invalid' where id = '00000000-0000-0000-0000-0000000000b1';
reset role;
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b1'),
  null,
  'con otro correo, la cuenta anterior deja de entrar'
);
set local role authenticated;

-- * Como vecina: no muda a nadie.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.move_person('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2',
    '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'una vecina no muda a nadie (ni siquiera con su cuenta anterior)'
);
select throws_ok(
  $$select public.move_pets(array['00000000-0000-0000-0000-0000000000e1']::uuid[], '00000000-0000-0000-0000-0000000000a2',
    '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'ni a una mascota'
);

-- * Como super administrador: asigna perfiles de personal.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}', true);
select lives_ok(
  $$update public.people set role = 'concierge' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'el super administrador asigna perfiles de personal'
);
select throws_ok(
  $$update public.people set role = 'resident' where id = '00000000-0000-0000-0000-0000000000b6'$$,
  '42501', null, 'pero tampoco cambia el suyo'
);

select * from finish();
rollback;
