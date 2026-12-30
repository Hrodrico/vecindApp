-- * Tests de la baja con autorización (pgTAP): qué mascotas la piden, que la casa no se la salte, quién responde y qué
-- * pasa cuando la familia se va.
begin;
select plan(48);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Dueña Demo Pérez', 'pm-duena@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Demo', 'pm-hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Vecino Demo', 'pm-vecino@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'pm-conserjeria@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'pm-admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'pm-duena@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'pm-hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'pm-vecino@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'pm-conserjeria@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'pm-admin@demo.invalid');
-- * Como la carga inicial: sin sesión.
insert into public.pets (id, community_id, unit_id, name, species) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luna', 'dog');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-0000-0000-0000000000%s", "role": "authenticated"}', p_user), true);
$$;
create function pg_temp.pet(p_name text) returns uuid language sql security definer as $$
  select id from public.pets where name = p_name and community_id = 'test-condo';
$$;
create function pg_temp.request(p_name text) returns uuid language sql security definer as $$
  select id from public.pet_removals where pet_id = pg_temp.pet(p_name) and closed_at is null;
$$;
create function pg_temp.is_active(p_name text) returns boolean language sql security definer as $$
  select active from public.pets where name = p_name and community_id = 'test-condo';
$$;
create function pg_temp.received(p_person text, p_kind text) returns bigint language sql security definer as $$
  select count(*) from public.notifications
  where person_id = ('00000000-0000-0000-0000-0000000000' || p_person)::uuid and kind = p_kind;
$$;

set local role authenticated;

-- * Qué mascotas la piden.
select pg_temp.act_as('c1');
select ok(not (select managed from public.pets where name = 'Luna'), 'la carga inicial queda sin marcar');
select lives_ok(
  $$insert into public.pets (community_id, unit_id, name, species, managed) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Rocco', 'dog', true)$$,
  'la dueña registra la suya'
);
select ok(not (select managed from public.pets where name = 'Rocco'), 'que no pide autorización, diga lo que diga el registro');
select pg_temp.act_as('c5');
select lives_ok(
  $$insert into public.pets (community_id, unit_id, name, species, managed) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat', false)$$,
  'la administración registra una en esa casa'
);
select ok((select managed from public.pets where name = 'Michi'), 'que sí la pide, diga lo que diga el registro');
select is(pg_temp.received('b1', 'pet-managed'), 1::bigint, 'le llega a la dueña');
select is(pg_temp.received('b2', 'pet-managed'), 0::bigint, 'no a su hijo');
select is(pg_temp.received('b3', 'pet-managed'), 0::bigint, 'ni a otra casa');

-- * La casa no se la salta.
select pg_temp.act_as('c1');
select throws_ok($$update public.pets set active = false where name = 'Michi'$$, '42501', null, 'la dueña no la da de baja');
select throws_ok($$update public.pets set managed = false where name = 'Michi'$$, '42501', null, 'ni le quita la marca');
select throws_ok($$select public.set_pet_managed(pg_temp.pet('Michi'), false)$$, '42501', null, 'ni con la función');
select lives_ok($$update public.pets set color = 'Naranjo' where name = 'Michi'$$, 'pero corrige su ficha');
select lives_ok($$update public.pets set active = false where name = 'Rocco'$$, 'y da de baja la que registró ella');
select ok(not pg_temp.is_active('Rocco'), 'que sale al tiro');

-- * Pedirla.
select throws_ok($$select public.request_pet_removal(pg_temp.pet('Luna'), 'died')$$, '22023', null, 'la que no pide autorización no se solicita');
select throws_ok($$select public.request_pet_removal(pg_temp.pet('Michi'), 'inventado')$$, '22023', null, 'ni con un motivo que no existe');
select throws_ok($$select public.request_pet_removal(pg_temp.pet('Michi'), 'other', '  ')$$, '22023', null, '"otro" lleva el motivo escrito');
select pg_temp.act_as('c2');
select throws_ok($$select public.request_pet_removal(pg_temp.pet('Michi'), 'died')$$, 'P0002', null, 'el hijo no la pide');
select pg_temp.act_as('c3');
select throws_ok($$select public.request_pet_removal(pg_temp.pet('Michi'), 'died')$$, 'P0002', null, 'ni otra casa');
select pg_temp.act_as('c1');
select lives_ok($$select public.request_pet_removal(pg_temp.pet('Michi'), 'not-ours', 'Es de la calle')$$, 'la pide la dueña');
select throws_ok($$select public.request_pet_removal(pg_temp.pet('Michi'), 'died')$$, '22023', null, 'una sola a la vez');
select ok(pg_temp.is_active('Michi'), 'mientras tanto sigue en el censo');
select results_eq($$select reason, requested_by from public.pet_removals$$, $$values ('not-ours', 'Dueña Demo')$$, 'ella ve su solicitud');
select throws_ok(
  $$insert into public.pet_removals (community_id, pet_id, reason, requested_by) values ('test-condo', pg_temp.pet('Michi'), 'died', 'X')$$,
  '42501', null, 'sin escribir directo'
);
select throws_ok($$select public.review_pet_removal(pg_temp.request('Michi'), true)$$, '42501', null, 'ni autorizársela sola');
select is(pg_temp.received('b5', 'pet-removal-requested'), 1::bigint, 'le llega a la administración');
select pg_temp.act_as('c4');
select is((select count(*) from public.pet_removals), 0::bigint, 'la conserjería no la ve');
select throws_ok($$select public.review_pet_removal(pg_temp.request('Michi'), true)$$, '42501', null, 'ni la responde');
select pg_temp.act_as('c3');
select is((select count(*) from public.pet_removals), 0::bigint, 'otro vecino tampoco');

-- * Responderla.
select pg_temp.act_as('c5');
select throws_ok($$select public.review_pet_removal(pg_temp.request('Michi'), false, ' ')$$, '22023', null, 'si no se autoriza, se dice por qué');
select throws_ok($$select public.set_pet_managed(pg_temp.pet('Michi'), false)$$, '22023', null, 'con una solicitud abierta no se quita la marca');
select lives_ok($$select public.review_pet_removal(pg_temp.request('Michi'), false, 'Lo vimos entrar a la casa')$$, 'la administración no la autoriza');
select ok(pg_temp.is_active('Michi'), 'y sigue en el censo');
select pg_temp.act_as('c1');
select is((select reply from public.pet_removals), 'Lo vimos entrar a la casa', 'la dueña lee por qué');
select lives_ok($$select public.request_pet_removal(pg_temp.pet('Michi'), 'rehomed')$$, 'y puede pedirla de nuevo');
select pg_temp.act_as('c5');
select lives_ok($$select public.review_pet_removal(pg_temp.request('Michi'), true)$$, 'esta vez se autoriza');
select ok(not pg_temp.is_active('Michi'), 'y sale del censo');
select is(pg_temp.received('b1', 'pet-removal-reviewed'), 2::bigint, 'las dos respuestas le llegan a la dueña');

-- * Una que ya estaba en el censo, y la familia que se va.
select lives_ok($$select public.set_pet_managed(pg_temp.pet('Luna'), true)$$, 'la administración la exige en una ficha puntual');
select pg_temp.act_as('c1');
select lives_ok($$select public.request_pet_removal(pg_temp.pet('Luna'), 'died')$$, 'la dueña la pide');
reset role;
update public.pets set active = false where id = pg_temp.pet('Luna');
select is((select outcome from public.pet_removals where pet_id = pg_temp.pet('Luna')), 'inactive', 'si sale por otro camino, la solicitud se cierra');

-- * Una mudanza de la familia, y otra que llega con la mascota aún en la casa.
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Pareja Demo', 'pm-pareja@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Nueva Demo', 'pm-nueva@demo.invalid', 'resident');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c6', 'pm-pareja@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c7', 'pm-nueva@demo.invalid');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a3', 'test-condo', 'casa-3', 'Casa 3'),
  ('00000000-0000-0000-0000-0000000000a4', 'test-condo', 'casa-4', 'Casa 4');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b6', 'owner_spouse');
insert into public.pets (id, community_id, unit_id, name, species) values
  ('00000000-0000-0000-0000-0000000000d9', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Nube', 'cat');
update public.pets set managed = true where id = '00000000-0000-0000-0000-0000000000d9';
create function pg_temp.visible() returns bigint language sql as $$
  select count(*) from public.pet_removals where pet_id = '00000000-0000-0000-0000-0000000000d9';
$$;
set local role authenticated;
select pg_temp.act_as('c1');
select lives_ok($$select public.request_pet_removal('00000000-0000-0000-0000-0000000000d9', 'rehomed')$$, 'la dueña pide otra baja');
select pg_temp.act_as('c6');
select is(pg_temp.visible(), 1::bigint, 'su cónyuge la ve');
reset role;
update public.unit_members set unit_id = '00000000-0000-0000-0000-0000000000a3'
where person_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b6');
update public.pets set unit_id = '00000000-0000-0000-0000-0000000000a3' where id = '00000000-0000-0000-0000-0000000000d9';
set local role authenticated;
select is(pg_temp.visible(), 1::bigint, 'y también después de mudarse');
reset role;
delete from public.unit_members where unit_id = '00000000-0000-0000-0000-0000000000a3';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b7', 'owner');
set local role authenticated;
select pg_temp.act_as('c7');
select is(
  (select count(*) from public.pets where id = '00000000-0000-0000-0000-0000000000d9') * 10 + pg_temp.visible(),
  10::bigint, 'quien llega después ve la mascota que quedó, no la solicitud'
);
reset role;
update public.unit_members set unit_id = '00000000-0000-0000-0000-0000000000a4' where person_id = '00000000-0000-0000-0000-0000000000b7';
update public.pets set unit_id = '00000000-0000-0000-0000-0000000000a4' where id = '00000000-0000-0000-0000-0000000000d9';
set local role authenticated;
select is(pg_temp.visible(), 0::bigint, 'ni si se muda con ella');
reset role;

-- * Limpieza.
alter table public.pet_removals disable trigger pet_removals_audit_fields;
update public.pet_removals set closed_at = now() - interval '13 months' where outcome = 'rejected' and community_id = 'test-condo';
select lives_ok($$select public.purge_old_pet_notices()$$, 'la limpieza corre');
select is((select count(*) from public.pet_removals where community_id = 'test-condo'), 3::bigint, 'y borra las que pasaron el plazo');

select * from finish();
rollback;
