-- * Tests del directorio editable (pgTAP): el comité cambia lo simple solo si la administración lo habilita.
begin;
select plan(17);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
update public.community_settings set enabled_toggles = array_append(enabled_toggles, 'committeeModules');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid');

insert into public.directory_groups (id, community_id, key, title, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', 'committee', 'Comité', 'comite@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', 'stewards', 'Mayordomía', null);
-- * Los integrantes del comité salen de Vecinos: los contactos a mano van en otro grupo.
insert into public.directory_contacts (id, community_id, group_id, name, role_title, sort_order) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '00000000-0000-0000-0000-0000000000d2', 'Pedro Demo', 'Mayordomo', 0),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', '00000000-0000-0000-0000-0000000000d2', 'Paula Demo', 'Jardinera', 1);
insert into public.directory_notes (id, community_id, title, body) values
  ('00000000-0000-0000-0000-0000000000f1', 'test-condo', 'Horarios', 'De 9 a 18');

set local role authenticated;

-- * Comité, sin la sección encendida: nada.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select throws_ok(
  $$select public.update_directory_contact_basics('00000000-0000-0000-0000-0000000000e1', 'Presidente', 'Casa 1', '+56 9 1111 1111')$$,
  '42501', null, 'el comité no edita contactos si la administración no lo habilitó'
);
select throws_ok(
  $$select public.set_toggle_enabled('communityCommitteeEdits', true)$$,
  '42501', null, 'ni se habilita a sí mismo'
);

-- * La administración lo habilita.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok($$select public.set_toggle_enabled('communityCommitteeEdits', true)$$, 'la administración lo habilita');
select is(
  (select enabled_toggles from public.community_settings where community_id = 'test-condo'),
  '{committeeModules,communityCommitteeEdits}'::text[],
  'queda en la lista de encendidas (parte apagada)'
);

-- * Comité habilitado: lo simple sí.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select lives_ok(
  $$select public.update_directory_contact_basics('00000000-0000-0000-0000-0000000000e1', 'Presidente', 'Casa 1', '+56 9 1111 1111')$$,
  'el comité cambia cargo, vivienda y teléfono'
);
select is(
  (select phone from public.directory_contacts where id = '00000000-0000-0000-0000-0000000000e1'),
  '+56 9 1111 1111',
  'y queda guardado'
);
select is(
  (select name from public.directory_contacts where id = '00000000-0000-0000-0000-0000000000e1'),
  'Pedro Demo',
  'sin tocar el nombre'
);
select lives_ok(
  $$select public.update_directory_group_phone('00000000-0000-0000-0000-0000000000d1', '+56 9 2222 2222')$$,
  'cambia el teléfono de un grupo'
);
select lives_ok(
  $$select public.update_directory_note_text('00000000-0000-0000-0000-0000000000f1', 'De 9 a 20')$$,
  'y el texto de la información útil'
);
select lives_ok(
  $$select public.move_directory_contact('00000000-0000-0000-0000-0000000000e2', -1)$$,
  'sube un contacto'
);
select results_eq(
  $$select name from public.directory_contacts order by sort_order$$,
  $$values ('Paula Demo'), ('Pedro Demo')$$,
  'y queda primero'
);
update public.directory_contacts set email = 'otro@demo.invalid' where id = '00000000-0000-0000-0000-0000000000e1';
select is(
  (select email from public.directory_contacts where id = '00000000-0000-0000-0000-0000000000e1'),
  null,
  'pero no cambia correos directo en la tabla'
);
select throws_ok(
  $$insert into public.directory_bank_accounts (community_id, holder, tax_id, bank, account_type, account_number)
    values ('test-condo', 'Otro', '1-9', 'Banco', 'Cuenta', '1')$$,
  '42501', null, 'ni la cuenta bancaria'
);

-- * El correo del comité lo cambia el comité siempre (decide si recibe la copia).
select lives_ok($$select public.set_committee_email('nuevo@demo.invalid')$$, 'el comité cambia su correo');
select is(
  (select email from public.directory_groups where key = 'committee'),
  'nuevo@demo.invalid',
  'en el grupo del comité'
);
select throws_ok(
  $$select public.set_committee_email('no-es-correo')$$,
  '22023', null, 'solo un correo válido'
);

-- * Un vecino: nada.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.update_directory_note_text('00000000-0000-0000-0000-0000000000f1', 'Hola')$$,
  '42501', null, 'un vecino no edita el directorio'
);

select * from finish();
rollback;
