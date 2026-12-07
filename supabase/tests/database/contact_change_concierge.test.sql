-- * Tests del aviso a conserjería de los cambios de Mi Perfil (pgTAP): parte apagado, lo enciende solo
-- * la administración y entonces entrega el correo de las cuentas de conserjería activas.
begin;
select plan(5);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role, active) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Demo', 'cc-vecina@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Conserjería Demo', 'cc-conserjeria@demo.invalid', 'concierge', true),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Conserje Antiguo', 'cc-antiguo@demo.invalid', 'concierge', false),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Comité Demo', 'cc-comite@demo.invalid', 'committee', true),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'cc-admin@demo.invalid', 'admin', true);
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', 'owner_spouse');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'cc-vecina@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'cc-comite@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'cc-admin@demo.invalid');

set local role authenticated;

-- * Parte apagado: no se le avisa a conserjería.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*) from public.contact_change_concierge_emails())::int, 0, 'parte apagado');

-- * El comité no lo enciende: envía datos de los vecinos a más personas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select throws_ok(
  $$select public.set_toggle_enabled('contactChangeConcierge', true)$$,
  '42501', null, 'el comité no lo enciende'
);

-- * La administración lo enciende.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok($$select public.set_toggle_enabled('contactChangeConcierge', true)$$, 'la administración lo enciende');

-- * Encendido, entrega solo el correo de las cuentas de conserjería activas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select results_eq(
  $$select * from public.contact_change_concierge_emails()$$,
  $$values ('cc-conserjeria@demo.invalid')$$,
  'encendido, entrega el correo de conserjería'
);

-- * Apagado de nuevo, deja de entregarlo.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select set_toggle_enabled('contactChangeConcierge', false);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*) from public.contact_change_concierge_emails())::int, 0, 'apagado, no lo entrega');

select * from finish();
rollback;
