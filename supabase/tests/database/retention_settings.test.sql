-- * Tests de los plazos de conservación (pgTAP): 18 meses por defecto, solo 12, 18, 24 o 48, y solo los cambia la administración.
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
  $$values (18, 18, 18, 18)$$,
  'un condominio nuevo parte con 18 meses en todos los plazos'
);
select is(
  (select inactive_person_retention_months from public.community_settings where community_id = 'test-condo'),
  48, 'y 48 para las personas dadas de baja'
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
  $$values (18)$$,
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

-- * Personas dadas de baja: se marca la fecha y, pasado el plazo, se anonimizan.
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, rut, phone, role) values
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Eva Antigua', 'eva@demo.invalid', '11111111-1', '+56 9 1111 1111', 'resident'),
  ('00000000-0000-0000-0000-0000000000b8', 'test-condo', 'Leo Reciente', 'leo@demo.invalid', '22222222-2', null, 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b7', 'tenant');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c7', 'eva@demo.invalid');
update public.people set auth_user_id = '00000000-0000-0000-0000-0000000000c7'
  where id = '00000000-0000-0000-0000-0000000000b7';

update public.people set active = false where id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000b8');
select is(
  (select count(*) from public.people where deactivated_at is not null and not active)::int, 2,
  'al dar de baja se guarda la fecha'
);
update public.people set deactivated_at = now() - interval '49 months' where id = '00000000-0000-0000-0000-0000000000b7';
update public.people set deactivated_at = now() - interval '47 months' where id = '00000000-0000-0000-0000-0000000000b8';

select is(public.purge_inactive_people(), 1, 'anonimiza solo a quien pasó el plazo (48 meses)');
select results_eq(
  $$select full_name, rut, email, phone, auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b7'$$,
  $$values ('Persona dada de baja', null::text, null::extensions.citext, null::text, null::uuid)$$,
  'sin nombre, documento, correo, teléfono ni cuenta'
);
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000000c7')::int, 0, 'su cuenta de ingreso se borra');
select is((select count(*) from public.unit_members where person_id = '00000000-0000-0000-0000-0000000000b7')::int, 0, 'y sus viviendas');
select is((select full_name from public.people where id = '00000000-0000-0000-0000-0000000000b8'), 'Leo Reciente', 'quien está dentro del plazo se conserva');
select is(
  (select count(*) from public.audit_log where record_id = '00000000-0000-0000-0000-0000000000b7' and new_data ->> 'full_name' = 'Persona dada de baja')::int,
  0, 'la anonimización no copia sus datos a la auditoría'
);
select throws_ok(
  $$update public.people set active = true where id = '00000000-0000-0000-0000-0000000000b7'$$,
  '42501', null, 'una persona anonimizada no se reactiva'
);

select * from finish();
rollback;
