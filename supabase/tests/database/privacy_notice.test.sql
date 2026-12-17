-- * Tests del aviso de privacidad (pgTAP): la página pública sin sesión, la constancia de lectura de cada persona y
-- * el resumen y el responsable, solo para la gestión.
begin;
select plan(14);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id, visitor_retention_months) values ('test-condo', 24);
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'priv-uno@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Vecino Dos', 'priv-dos@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'priv-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'priv-admin@demo.invalid', 'admin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'priv-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'priv-dos@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'priv-admin@demo.invalid');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

-- * Sin sesión: lo que publica la página.
set local role anon;
select is(
  (select visitor_months from public.public_privacy_notice('test-condo')), 24, 'sin sesión se leen los plazos'
);
select is(
  (select controller_name from public.public_privacy_notice('test-condo')), null,
  'y el responsable, vacío hasta que la administración lo complete'
);
select throws_ok($$select public.read_privacy_notice('v1')$$, '42501', null, 'sin sesión no se deja constancia');
select throws_ok($$select * from public.privacy_notice_reads$$, '42501', null, 'ni se leen las lecturas');

-- * La administración completa el responsable.
set local role authenticated;
select pg_temp.login('5');
select lives_ok(
  $$update public.community_settings set privacy_controller_name = 'Comunidad de prueba',
      privacy_contact_email = 'admin@prueba.invalid' where community_id = 'test-condo'$$,
  'la administración completa el responsable'
);
select throws_ok(
  $$update public.community_settings set privacy_contact_email = 'no-es-correo' where community_id = 'test-condo'$$,
  '23514', null, 'el correo debe parecer un correo'
);
set local role anon;
select is(
  (select contact_email from public.public_privacy_notice('test-condo')), 'admin@prueba.invalid',
  'el correo de contacto queda público'
);

-- * Cada persona deja constancia por sí misma.
set local role authenticated;
select pg_temp.login('1');
select lives_ok($$select public.read_privacy_notice('v1')$$, 'la vecina deja constancia');
select lives_ok($$select public.read_privacy_notice('v2')$$, 'y al cambiar el aviso, de la versión nueva');
select is(
  (select version from public.privacy_notice_reads), 'v2', 'una sola fila por persona, con la última versión'
);
select is(
  (select count(*)::integer from public.privacy_notice_summary('v2')
   where read_count > 0), 0, 'el vecino no ve el resumen'
);

select pg_temp.login('2');
select is((select count(*)::integer from public.privacy_notice_reads), 0, 'el vecino no ve lo que leyó otro');

select pg_temp.login('5');
select is(
  (select row(read_count, total)::text from public.privacy_notice_summary('v2')), '(1,3)',
  'la administración ve cuántos leyeron la versión vigente, sin contar la caseta'
);
select is((select count(*)::integer from public.privacy_notice_reads), 1, 'y las lecturas del condominio');

select * from finish();
rollback;
