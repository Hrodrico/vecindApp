-- * Tests de las mejoras de mantención (pgTAP): apoyos, preguntas, editar o retirar, confirmar y correos.
begin;
select plan(18);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'beto@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Oficina Demo', 'oficina@demo.invalid', 'admin');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'carla@demo.invalid');
-- * Una común y una de la Casa 1, reportadas por Ana (sin sesión: el seed respeta quien reporta).
insert into public.maintenance_requests (id, community_id, title, category, scope, unit_id, reporter_id) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Luminaria', 'lighting', 'common', null, '00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', 'Filtración', 'water', 'unit', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');

set local role authenticated;

-- * Beto apoya la común, pero no puede apoyar a nombre de otro ni ve la de la Casa 1.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.maintenance_supports (community_id, request_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b2')$$,
  'un vecino apoya un problema común'
);
select throws_ok(
  $$insert into public.maintenance_supports (community_id, request_id, person_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'pero no a nombre de otra persona'
);
select throws_ok(
  $$insert into public.maintenance_comments (community_id, request_id, body)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'Yo también')$$,
  '42501', null, 'ni pregunta en una que no reportó'
);
select throws_ok(
  $$select public.edit_own_maintenance('00000000-0000-0000-0000-0000000000e1', 'Cambiado', '', 'other', 'normal')$$,
  '42501', null, 'ni edita una ajena'
);
select is_empty(
  $$select * from public.maintenance_reporter('00000000-0000-0000-0000-0000000000e1')$$,
  'ni sabe quién la reportó'
);
select hasnt_column('public', 'maintenance_requests', 'reporter_name', 'el nombre de quien reportó no queda en la solicitud');
select is((select array_agg(e) from public.maintenance_alert_emails() e), array['oficina@demo.invalid'], 'los avisos van solo a la administración');

-- * Ana edita la suya y pregunta; la gestión le responde.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$select public.edit_own_maintenance('00000000-0000-0000-0000-0000000000e2', 'Filtración en el baño', 'Detalle', 'water', 'urgent')$$,
  'quien reportó edita la suya mientras sigue abierta'
);
select lives_ok(
  $$insert into public.maintenance_comments (community_id, request_id, body)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e2', '¿Cuándo vienen?')$$,
  'y pregunta'
);
select is(
  (select author_name from public.maintenance_comments where request_id = '00000000-0000-0000-0000-0000000000e2'),
  null,
  'sin guardar su nombre (lo leería quien ve la solicitud)'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select results_eq(
  $$select name, email from public.maintenance_reporter('00000000-0000-0000-0000-0000000000e2')$$,
  $$values ('Ana Demo', 'ana@demo.invalid')$$,
  'la gestión ve quién la reportó y su correo para avisarle'
);
select lives_ok(
  $$insert into public.maintenance_comments (community_id, request_id, body)
    values ('test-condo', '00000000-0000-0000-0000-0000000000e2', 'Vamos el lunes')$$,
  'la gestión responde'
);
select lives_ok(
  $$select public.change_maintenance_status('00000000-0000-0000-0000-0000000000e2', 'resolved', 'Listo')$$,
  'la gestión la resuelve'
);
select throws_ok(
  $$select public.confirm_maintenance('00000000-0000-0000-0000-0000000000e2', false)$$,
  '42501', null, 'la gestión no la reabre a nombre de quien reportó'
);

-- * Ana dice que no quedó bien: se reabre con su nota.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$select public.confirm_maintenance('00000000-0000-0000-0000-0000000000e2', false, 'Sigue goteando')$$,
  'quien reportó dice que no quedó resuelto'
);
select is(
  (select status::text from public.maintenance_requests where id = '00000000-0000-0000-0000-0000000000e2'),
  'open',
  'y se reabre'
);

-- * La gestión la vuelve a resolver y la cierra definitivamente.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select public.change_maintenance_status('00000000-0000-0000-0000-0000000000e2', 'resolved');
select lives_ok(
  $$select public.confirm_maintenance('00000000-0000-0000-0000-0000000000e2', true)$$,
  'la gestión la cierra definitivamente'
);
select is(
  (select confirmed_by_reporter from public.maintenance_requests where id = '00000000-0000-0000-0000-0000000000e2'),
  false,
  'queda cerrada por la gestión (no por quien la reportó)'
);

select * from finish();
rollback;
