-- * Tests de los plazos de conservación (pgTAP): 18 meses por defecto (24 la auditoría y las personas), solo 12, 18, 24 o 36, y solo los cambia la administración.
begin;
select plan(17);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid');

select results_eq(
  $$select reservation_retention_months, visitor_retention_months, frequent_visitor_retention_months,
      audit_retention_months from public.community_settings where community_id = 'test-condo'$$,
  $$values (18, 18, 18, 24)$$,
  'un condominio nuevo parte con 18 meses, y 24 la auditoría'
);
select is(
  (select inactive_person_retention_months from public.community_settings where community_id = 'test-condo'),
  24, 'y 24 las personas dadas de baja'
);
select throws_ok(
  $$update public.community_settings set visitor_retention_months = 6 where community_id = 'test-condo'$$,
  '23514', null, 'un plazo fuera de las opciones se rechaza'
);
select throws_ok(
  $$update public.community_settings set audit_retention_months = 60 where community_id = 'test-condo'$$,
  '23514', null, 'también uno mayor'
);

set local role authenticated;

-- * El comité no los cambia (RLS: el update no toca filas).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is_empty(
  $$update public.community_settings set audit_retention_months = 12 where community_id = 'test-condo' returning 1$$,
  'el comité no cambia los plazos'
);
select results_eq(
  $$select audit_retention_months from public.community_settings$$,
  $$values (24)$$,
  'pero los puede leer'
);

-- * La administración sí, y queda en la auditoría.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select isnt_empty(
  $$update public.community_settings set visitor_retention_months = 24, audit_retention_months = 12
    where community_id = 'test-condo' returning 1$$,
  'la administración cambia los plazos'
);
select results_eq(
  $$select visitor_retention_months, audit_retention_months from public.community_settings$$,
  $$values (24, 12)$$,
  'quedan guardados'
);

reset role;
select results_eq(
  $$select (old_data ->> 'visitor_retention_months')::int, (new_data ->> 'visitor_retention_months')::int, actor_person_id
    from public.audit_log
    where table_name = 'community_settings' and action = 'UPDATE' and community_id = 'test-condo'
      and actor_person_id is not null$$,
  $$values (18, 24, '00000000-0000-0000-0000-0000000000b5'::uuid)$$,
  'el cambio queda en la auditoría con quién lo hizo'
);

-- * Personas dadas de baja: se marca la fecha y, pasado el plazo, se borran. Sin sesión, como el sistema.
select set_config('request.jwt.claims', '', true);
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, rut, phone, role) values
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Eva Antigua', 'eva@demo.invalid', '11111111-1', '+56 9 1111 1111', 'resident'),
  ('00000000-0000-0000-0000-0000000000b8', 'test-condo', 'Leo Reciente', 'leo@demo.invalid', '22222222-2', null, 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b7', 'tenant');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c7', 'eva@demo.invalid');

-- * La administración publica y Eva comenta desde su vivienda (el muro copia su nombre y su casa).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
insert into public.wall_posts (id, community_id, title, published_at)
  values ('00000000-0000-0000-0000-0000000000d1', 'test-condo', 'Hola', now());
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c7", "role": "authenticated"}', true);
insert into public.wall_comments (community_id, post_id, body, author_unit_id)
  values ('test-condo', '00000000-0000-0000-0000-0000000000d1', 'Qué lindo', '00000000-0000-0000-0000-0000000000a1');
reset role;
select set_config('request.jwt.claims', '', true);

update public.people set active = false where id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000b8');
select is(
  (select count(*) from public.people where deactivated_at is not null and not active)::int, 2,
  'al dar de baja se guarda la fecha'
);
update public.people set deactivated_at = now() - interval '25 months' where id = '00000000-0000-0000-0000-0000000000b7';
update public.people set deactivated_at = now() - interval '23 months' where id = '00000000-0000-0000-0000-0000000000b8';

select is(public.purge_inactive_people(), 1, 'borra solo a quien pasó el plazo (24 meses)');
select is((select count(*) from public.people where id = '00000000-0000-0000-0000-0000000000b7')::int, 0, 'la persona se borra');
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000000c7')::int, 0, 'y su cuenta de ingreso');
select results_eq(
  $$select author_id, author_name, author_unit_label, body from public.wall_comments$$,
  $$values (null::uuid, 'Ex residente', null::text, 'Qué lindo')$$,
  'su comentario se conserva como "Ex residente", sin su casa'
);
select is((select full_name from public.people where id = '00000000-0000-0000-0000-0000000000b8'), 'Leo Reciente', 'quien está dentro del plazo se conserva');
select is(
  (select count(*) from public.audit_log where action = 'DELETE' and record_id = '00000000-0000-0000-0000-0000000000b7')::int,
  0, 'el borrado no copia sus datos a la auditoría'
);
update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b8';
select is(
  (select deactivated_at from public.people where id = '00000000-0000-0000-0000-0000000000b8'), null,
  'al reactivarla se borra la fecha de baja'
);

select * from finish();
rollback;
