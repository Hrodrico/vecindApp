-- * Tests del ingreso seguro (pgTAP): solo el super administrador lo enciende; con la app de códigos activa,
-- * una sesión que entró solo con el código del correo no es nadie para la base hasta verificarla (la
-- * passkey basta sola); restablecer el ingreso es de la administración (vecinos) y del super administrador.
begin;
select plan(20);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role, active) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Segura', 'ls-vecina@demo.invalid', 'resident', true),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Conserjería Demo', 'ls-conserjeria@demo.invalid', 'concierge', true),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Comité Demo', 'ls-comite@demo.invalid', 'committee', true),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'ls-admin@demo.invalid', 'admin', true),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Super Demo', 'ls-super@demo.invalid', 'superadmin', true);
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', 'owner_spouse');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ls-vecina@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'ls-conserjeria@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'ls-comite@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'ls-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'ls-super@demo.invalid');
-- * La vecina activó la app de códigos; conserjería tiene una passkey en la caseta.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'App', 'totp', 'verified', now(), now());
insert into auth.webauthn_credentials (user_id, credential_id, public_key) values
  ('00000000-0000-0000-0000-0000000000c2', '\x01', '\x02');

set local role authenticated;

-- * Solo el super administrador lo enciende: depende del dominio y del panel de Supabase.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated", "aal": "aal1"}', true);
select throws_ok($$select public.set_toggle_enabled('loginTotp', true)$$, '42501', null, 'la administración no lo enciende');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated", "aal": "aal1"}', true);
select lives_ok($$select public.set_toggle_enabled('loginTotp', true)$$, 'el super administrador enciende la app de códigos');
select lives_ok($$select public.set_toggle_enabled('loginPasskey', true)$$, 'y la passkey');

-- * La pantalla de ingreso, sin sesión, sabe si ofrece la passkey.
set local role anon;
select is(public.login_passkey_enabled('test-condo'), true, 'sin sesión se sabe si hay passkey');
select is(public.login_passkey_enabled('otro'), false, 'otro condominio: no');
set local role authenticated;

-- * Con la app de códigos activa y solo el código del correo (aal1), la base no la reconoce.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal1", "amr": [{"method": "otp"}]}', true);
select is(public.session_verified(), false, 'aal1 con app de códigos: sin verificar');
select is(public.current_person_id(), null, 'sin verificar no es nadie');
select is((select count(*) from public.people)::int, 0, 'ni ve su propia fila');
select is(public.is_unit_member('00000000-0000-0000-0000-0000000000a1'), false, 'ni su vivienda');

-- * Tras el código de la app (aal2) o al entrar con passkey, sí.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal2"}', true);
select is(public.current_person_id(), '00000000-0000-0000-0000-0000000000b1'::uuid, 'aal2: verificada');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated", "aal": "aal1", "amr": [{"method": "passkey"}]}', true);
select is(public.current_person_id(), '00000000-0000-0000-0000-0000000000b1'::uuid, 'la passkey basta sola');

-- * Quien no activó la app de códigos sigue igual que siempre.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated", "aal": "aal1"}', true);
select is(public.current_person_id(), '00000000-0000-0000-0000-0000000000b4'::uuid, 'sin app de códigos no cambia nada');

-- * Antes de apagarla, el super administrador sabe cuántos la usan; la administración no.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated", "aal": "aal1"}', true);
select results_eq($$select totp, passkeys from public.secure_login_usage()$$, $$values (1, 1)$$, 'el super administrador ve cuántos la usan');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated", "aal": "aal1"}', true);
select results_eq($$select totp, passkeys from public.secure_login_usage()$$, $$values (0, 0)$$, 'la administración no');

-- * La administración ve a quién puede restablecer: vecinos, no el personal.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated", "aal": "aal1"}', true);
select results_eq(
  $$select person_id, totp, passkeys from public.people_with_secure_login()$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid, true, 0)$$,
  'la administración ve a la vecina con app de códigos'
);
select throws_ok(
  $$select public.reset_secure_login('00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'la administración no restablece al personal'
);
select lives_ok($$select public.reset_secure_login('00000000-0000-0000-0000-0000000000b1')$$, 'restablece a la vecina');
select throws_ok(
  $$select public.reset_secure_login('00000000-0000-0000-0000-0000000000b1')$$,
  'P0002', null, 'sin nada que restablecer, lo avisa'
);

-- * El super administrador restablece también al personal.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated", "aal": "aal1"}', true);
select lives_ok($$select public.reset_secure_login('00000000-0000-0000-0000-0000000000b2')$$, 'el super administrador restablece a conserjería');

-- * Queda en la auditoría (las tablas de auth no la tienen).
reset role;
select is(
  (select count(*) from public.audit_log where table_name = 'secure_login' and community_id = 'test-condo')::int,
  2,
  'cada restablecimiento queda en la auditoría'
);

select * from finish();
rollback;
