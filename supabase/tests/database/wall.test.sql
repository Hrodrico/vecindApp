-- * Tests del muro (pgTAP): quién publica, borradores, autor no suplantable, me gusta, comentarios y moderación.
begin;
select plan(28);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro condominio');
insert into public.community_settings (community_id) values ('test-condo'), ('otro-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2'),
  ('00000000-0000-0000-0000-0000000000a3', 'test-condo', 'casa-3', 'Casa 3');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Eva Demo', 'eva@demo.invalid', 'events'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b9', 'otro-condo', 'Otra Admin', 'otra@demo.invalid', 'admin');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b3', 'tenant');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'eva@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'conserje@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c9', 'otra@demo.invalid');

set local role authenticated;

-- * Como Eva (encargada de eventos): crea una etiqueta y una publicación en borrador.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.wall_tags (id, community_id, name) values ('00000000-0000-0000-0000-0000000000f1', 'test-condo', 'Navidad')$$,
  'la encargada de eventos crea etiquetas'
);
select lives_ok(
  $$insert into public.wall_posts (id, community_id, title, tag_id, author_unit_id, author_name, author_role)
    values ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Así quedó la conserjería', '00000000-0000-0000-0000-0000000000f1',
            '00000000-0000-0000-0000-0000000000a3', 'Otra persona', 'admin')$$,
  'y publica en el muro'
);
reset role;
select is(
  (select array[author_name, author_role::text, author_unit_label] from public.wall_posts where id = '00000000-0000-0000-0000-0000000000e1'),
  array['Eva Demo', 'events', 'Casa 3'],
  'el autor sale de la sesión y no se puede suplantar'
);
set local role authenticated;

-- * Como Ana (vecina): no ve el borrador, no publica ni crea etiquetas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*) from public.wall_posts)::int, 0, 'un borrador solo lo ve su autor');
select throws_ok(
  $$insert into public.wall_posts (community_id, title) values ('test-condo', 'Hola')$$,
  '42501', null, 'una vecina no publica en el muro'
);
select throws_ok(
  $$insert into public.wall_tags (community_id, name) values ('test-condo', 'Otra')$$,
  '42501', null, 'ni crea etiquetas'
);
select throws_ok(
  $$insert into public.wall_likes (community_id, post_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'no se da me gusta a un borrador'
);

-- * Eva publica el borrador.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
update public.wall_posts set published_at = now() where id = '00000000-0000-0000-0000-0000000000e1';
insert into public.wall_photos (id, community_id, post_id, storage_path, width, height, sort_order)
values ('00000000-0000-0000-0000-0000000000a7', 'test-condo', '00000000-0000-0000-0000-0000000000e1', 'test-condo/00000000-0000-0000-0000-0000000000e1/eva.webp', 10, 10, 0);

-- * Ana ahora la ve, da me gusta y comenta (desde su casa; no puede usar otra).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*) from public.wall_posts)::int, 1, 'publicada, la ve todo el condominio');
select lives_ok(
  $$insert into public.wall_likes (community_id, post_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1')$$,
  'una vecina da me gusta'
);
select throws_ok(
  $$insert into public.wall_likes (community_id, post_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'pero no a nombre de otra persona'
);
select lives_ok(
  $$insert into public.wall_comments (id, community_id, post_id, body, author_unit_id)
    values ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000e1', '¡Qué lindo!',
            '00000000-0000-0000-0000-0000000000a1')$$,
  'y comenta'
);
select lives_ok(
  $$insert into public.wall_comments (id, community_id, post_id, body, author_unit_id)
    values ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000e1', 'Me equivoqué',
            '00000000-0000-0000-0000-0000000000a2')$$,
  'un comentario con una vivienda ajena se guarda'
);
select is(
  (select author_unit_label from public.wall_comments where id = '00000000-0000-0000-0000-0000000000d2'),
  null,
  'pero sin esa vivienda'
);
delete from public.wall_comments where id = '00000000-0000-0000-0000-0000000000d2';
select is((select count(*) from public.wall_comments)::int, 1, 'la autora borra su propio comentario');
delete from public.wall_posts where id = '00000000-0000-0000-0000-0000000000e1';
select is((select count(*) from public.wall_posts)::int, 1, 'una vecina no borra publicaciones ajenas');
select throws_ok(
  $$insert into public.wall_photos (community_id, post_id, storage_path, width, height, sort_order)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'test-condo/00000000-0000-0000-0000-0000000000e1/ana.webp', 10, 10, 1)$$,
  '42501', null, 'ni les agrega fotos'
);

-- * Conserjería también comenta y da me gusta.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.wall_comments (community_id, post_id, body)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'Gracias a todos')$$,
  'conserjería comenta'
);

-- * Eva no modera comentarios ajenos.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
delete from public.wall_comments where id = '00000000-0000-0000-0000-0000000000d1';
select is((select count(*) from public.wall_comments)::int, 2, 'la encargada de eventos no borra comentarios ajenos');

-- * Otro condominio no ve nada.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}', true);
select is((select count(*) from public.wall_posts)::int, 0, 'otro condominio no ve el muro');

-- * Carla (comité) modera: borra un comentario ofensivo y una publicación.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
delete from public.wall_comments where id = '00000000-0000-0000-0000-0000000000d1';
select is((select count(*) from public.wall_comments)::int, 1, 'el comité borra comentarios de otros');
select lives_ok(
  $$insert into public.upcoming_events (community_id, title, starts_at, link_url)
    values ('test-condo', 'Navidad', now() + interval '10 days', 'https://forms.example.com/navidad')$$,
  'el comité anuncia el próximo evento'
);
select lives_ok(
  $$insert into public.wall_photos (community_id, post_id, storage_path, width, height, sort_order)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'test-condo/00000000-0000-0000-0000-0000000000e1/carla.webp', 10, 10, 1)$$,
  'el comité agrega una foto que el autor olvidó'
);
select lives_ok(
  $$select public.reorder_wall_photos('00000000-0000-0000-0000-0000000000e1',
    array[(select id from public.wall_photos where storage_path = 'test-condo/00000000-0000-0000-0000-0000000000e1/carla.webp'), '00000000-0000-0000-0000-0000000000a7']::uuid[])$$,
  'y las ordena: intercambia posiciones en un solo paso'
);
select is(
  (select array_agg(storage_path order by sort_order) from public.wall_photos where post_id = '00000000-0000-0000-0000-0000000000e1'),
  array['test-condo/00000000-0000-0000-0000-0000000000e1/carla.webp', 'test-condo/00000000-0000-0000-0000-0000000000e1/eva.webp'],
  'en el orden pedido'
);
select throws_ok(
  $$select public.reorder_wall_photos('00000000-0000-0000-0000-0000000000e1', array['00000000-0000-0000-0000-0000000000a7']::uuid[])$$,
  '22023', null, 'el orden debe traer todas las fotos'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.reorder_wall_photos('00000000-0000-0000-0000-0000000000e1',
    array['00000000-0000-0000-0000-0000000000a7', (select id from public.wall_photos where storage_path = 'test-condo/00000000-0000-0000-0000-0000000000e1/carla.webp')]::uuid[])$$,
  '42501', null, 'una vecina no ordena fotos ajenas'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
delete from public.wall_posts where id = '00000000-0000-0000-0000-0000000000e1';
select is((select count(*) from public.wall_posts)::int, 0, 'y borra publicaciones');

reset role;
select is(
  (select count(*) from public.audit_log where table_name = 'wall_comments' and action = 'DELETE'
   and record_id = '00000000-0000-0000-0000-0000000000d1' and actor_person_id = '00000000-0000-0000-0000-0000000000b2')::int,
  1,
  'la moderación queda en la auditoría'
);

select * from finish();
rollback;
