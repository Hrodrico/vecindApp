-- * Tests del directorio (pgTAP): lo ve el condominio, no otros; lo mantiene la administración.
begin;
select plan(11);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro condominio');
insert into public.community_settings (community_id) values ('test-condo'), ('otro-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Demo', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'conserje@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b9', 'otro-condo', 'Otra Admin', 'otra@demo.invalid', 'admin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'conserje@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c9', 'otra@demo.invalid');

insert into public.directory_groups (id, community_id, title, phone) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', 'Conserjería', '+56 9 0000 0002');
insert into public.directory_contacts (community_id, group_id, name, role_title) values
  ('test-condo', '00000000-0000-0000-0000-0000000000d1', 'Pedro Demo', 'Conserje');
insert into public.directory_bank_accounts (community_id, holder, tax_id, bank, account_type, account_number) values
  ('test-condo', 'Condominio de prueba', '11.111.111-1', 'Banco demo', 'Cuenta corriente', '000-000-000');

set local role authenticated;

-- * Como Ana (vecina): ve el directorio de su condominio, pero no lo cambia.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*) from public.directory_contacts)::int, 1, 'una vecina ve los contactos');
select is((select count(*) from public.directory_bank_accounts)::int, 1, 'y la cuenta del condominio');
select throws_ok(
  $$insert into public.directory_links (community_id, label, url) values ('test-condo', 'Reglamento', 'https://example.com')$$,
  '42501', null, 'una vecina no agrega documentos'
);
update public.directory_bank_accounts set account_number = '999' where community_id = 'test-condo';
select is(
  (select account_number from public.directory_bank_accounts), '000-000-000', 'ni cambia la cuenta bancaria'
);

-- * Como conserjería: lo ve (para dar los contactos), pero no lo mantiene.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select is((select count(*) from public.directory_groups)::int, 1, 'conserjería ve el directorio');
select throws_ok(
  $$insert into public.directory_notes (community_id, title, body) values ('test-condo', 'Hola', 'Texto')$$,
  '42501', null, 'pero no lo mantiene'
);

-- * Como Carla (comité): ya no escribe directo en el directorio (solo lo simple, si se lo habilitan).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select throws_ok(
  $$insert into public.directory_links (community_id, label, url) values ('test-condo', 'Reglamento', 'https://example.com/reglamento')$$,
  '42501', null, 'el comité no agrega documentos'
);

-- * Como la administración: lo mantiene.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.directory_links (community_id, label, url) values ('test-condo', 'Reglamento', 'https://example.com/reglamento')$$,
  'la administración agrega documentos'
);
select throws_ok(
  $$insert into public.directory_links (community_id, label, url) values ('test-condo', 'Inseguro', 'http://example.com')$$,
  '23514', null, 'solo enlaces https'
);
select throws_ok(
  $$insert into public.directory_notes (community_id, title, body) values ('otro-condo', 'Hola', 'Texto')$$,
  '42501', null, 'la administración no escribe en otro condominio'
);

-- * Como la administración de otro condominio: no ve este directorio.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}', true);
select is((select count(*) from public.directory_contacts)::int, 0, 'otro condominio no ve los contactos');

select * from finish();
rollback;
