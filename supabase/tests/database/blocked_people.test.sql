-- * Tests del bloqueo (pgTAP): solo el super administrador bloquea y ve a los bloqueados; bloqueada, una persona
-- * del comité pierde la gestión y no comenta ni da me gusta, pero sigue entrando como vecina.
begin;
select plan(17);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Carla Comité', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Ana Admin', 'ana@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Sofía Super', 'sofia@demo.invalid', 'superadmin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'sofia@demo.invalid');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- * Una publicación de la administración, ya publicada (el autor lo copia la base de la sesión).
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
insert into public.wall_posts (id, community_id, title, author_name, author_role)
values ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Aviso', 'Ana', 'admin');
reset role;
update public.wall_posts set published_at = now() where id = '00000000-0000-0000-0000-0000000000e1';
set local role authenticated;

-- * Antes del bloqueo, el comité gestiona y comenta.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select ok(public.has_any_role('{committee}'), 'el comité tiene su perfil');
select ok(not public.current_person_blocked(), 'no está bloqueada');

-- * La administración no bloquea ni ve a los bloqueados.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select throws_ok(
  $$insert into public.blocked_people (community_id, person_id) values ('test-condo', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'la administración no bloquea'
);

-- * El super administrador bloquea a un vecino, pero no al personal ni a sí mismo.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select lives_ok(
  $$insert into public.blocked_people (community_id, person_id) values ('test-condo', '00000000-0000-0000-0000-0000000000b1')$$,
  'el super administrador bloquea a alguien del comité'
);
select throws_ok(
  $$insert into public.blocked_people (community_id, person_id) values ('test-condo', '00000000-0000-0000-0000-0000000000b2')$$,
  '23514', null, 'al personal no se le bloquea'
);
select throws_ok(
  $$insert into public.blocked_people (community_id, person_id) values ('test-condo', '00000000-0000-0000-0000-0000000000b3')$$,
  '23514', null, 'el super administrador no se bloquea'
);
select is((select count(*)::int from public.blocked_people), 1, 'el super administrador ve a los bloqueados');
select ok(public.has_any_role('{superadmin}'), 'el super administrador conserva su perfil');

-- * La administración no sabe quién está bloqueado.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select is_empty($$select * from public.blocked_people$$, 'la administración no ve a los bloqueados');
select ok(not public.current_person_blocked(), 'ni le aparece como propio');

-- * Bloqueada, vale como vecina: sin gestión ni voz, pero sigue entrando.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select ok(public.current_person_blocked(), 'sabe que está bloqueada (para el aviso)');
select ok(not public.has_any_role('{committee}'), 'pierde el perfil del comité');
select ok(public.has_any_role('{resident}'), 'vale como vecina');
select is(public.current_person_id(), '00000000-0000-0000-0000-0000000000b1'::uuid, 'sigue entrando');
select throws_ok(
  $$insert into public.wall_comments (community_id, post_id, body) values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'Hola')$$,
  '42501', null, 'no comenta'
);
select throws_ok(
  $$insert into public.wall_likes (community_id, post_id, person_id) values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'no da me gusta'
);

-- * El super administrador la desbloquea y vuelve todo.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
delete from public.blocked_people where person_id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select ok(public.has_any_role('{committee}'), 'desbloqueada, recupera su perfil');

select * from finish();
rollback;
