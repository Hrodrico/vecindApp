-- * Tests del certificado de residencia en PDF (pgTAP): la administración carga los datos y la firma, el vecino
-- * emite para su vivienda con folio correlativo y la verificación pública no muestra el RUT. Se revierte al final.
begin;
select plan(20);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role, rut) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'rc-ana@demo.invalid', 'resident', '11111111-1'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'rc-beto@demo.invalid', 'resident', '22222222-2'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Caro Demo', 'rc-caro@demo.invalid', 'admin', null),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Dani Demo', 'rc-dani@demo.invalid', 'resident', '33333333-3');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'owner_spouse'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b4', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rc-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'rc-caro@demo.invalid');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

set local role authenticated;

-- * Apagado y sin datos, no se emite.
select pg_temp.login('1');
select throws_ok(
  $$select * from public.issue_residence_certificate('00000000-0000-0000-0000-0000000000a1',
    '{00000000-0000-0000-0000-0000000000b1}', null)$$,
  '42501', 'El certificado en PDF está desactivado.', 'apagado no se emite'
);
select throws_ok(
  $$select public.set_toggle_enabled('residenceCertificatePdf', true)$$,
  '42501', null, 'un vecino no lo enciende'
);
select throws_ok(
  $$select public.save_certificate_settings('1-9', 'Calle 1', 'Comuna', 'Empresa', '2-7', 'Rep', '3-5', 20)$$,
  '42501', null, 'un vecino no carga los datos del emisor'
);

-- * La administración lo enciende, pero aún falta la firma.
select pg_temp.login('3');
select public.set_toggle_enabled('residenceCertificatePdf', true);
select public.save_certificate_settings(
  '53.000.000-0', 'Calle Falsa 123', 'Comuna Demo', 'Administradora Demo', '76.000.000-0', 'Rep Demo', '9.999.999-9', 20
);
select pg_temp.login('1');
select throws_ok(
  $$select * from public.issue_residence_certificate('00000000-0000-0000-0000-0000000000a1',
    '{00000000-0000-0000-0000-0000000000b1}', null)$$,
  '22023', 'La administración aún no completa los datos del certificado.', 'sin firma no se emite'
);

select pg_temp.login('3');
select public.set_certificate_signature(encode('\x89504e47'::bytea, 'base64'), 300, 120);
select is(
  (select width from public.certificate_signature_preview()), 300, 'la administración ve la firma cargada'
);

-- * El vecino emite: folio 1 y 2, para personas de su vivienda.
select pg_temp.login('1');
select is((select count(*)::int from public.certificate_signature_preview()), 0, 'un vecino no ve la firma suelta');
select is(
  (select folio from public.issue_residence_certificate('00000000-0000-0000-0000-0000000000a1',
    '{00000000-0000-0000-0000-0000000000b1,00000000-0000-0000-0000-0000000000b2}', 'Trámite')),
  1, 'el primero lleva el folio 1'
);
select results_eq(
  $$select signature_base64, logo_base64 is null from public.issue_residence_certificate(
    '00000000-0000-0000-0000-0000000000a1', '{00000000-0000-0000-0000-0000000000b1}', null)$$,
  $$values (encode('\x89504e47'::bytea, 'base64'), true)$$,
  'quien emite recibe la firma para el PDF; sin logo de la administración se emite igual'
);
select throws_ok(
  $$select public.set_certificate_logo(encode('\x89504e47'::bytea, 'base64'), 200, 80)$$,
  '42501', 'Solo la administración cambia el logo.', 'un vecino no cambia el logo'
);
select throws_ok(
  $$select * from public.issue_residence_certificate('00000000-0000-0000-0000-0000000000a1',
    '{00000000-0000-0000-0000-0000000000b4}', null)$$,
  '22023', 'Elige personas de tu vivienda.', 'no incluye a alguien de otra vivienda'
);
select throws_ok(
  $$select * from public.issue_residence_certificate('00000000-0000-0000-0000-0000000000a2',
    '{00000000-0000-0000-0000-0000000000b4}', null)$$,
  '42501', 'Solo se emite para tu propia vivienda.', 'no emite para otra vivienda'
);
select is((select count(*)::int from public.residence_certificates), 0, 'un vecino no lee el registro de emisiones');
select throws_ok(
  $$insert into public.residence_certificates (community_id, folio, unit_label, people, expires_at)
    values ('test-condo', 99, 'Casa 1', '[{"name":"X"}]', now())$$,
  '42501', null, 'no se escribe directo en el registro'
);

-- * La administración ve el registro y le llegó el aviso.
select pg_temp.login('3');
select is(
  (select array_agg(folio order by folio) from public.residence_certificates), '{1,2}'::int[],
  'la administración ve las emisiones con folios correlativos'
);
select is(
  (select count(*)::int from public.notifications where kind = 'certificate-issued'), 2,
  'cada emisión avisa a la administración'
);

-- * La verificación es pública: nombres y fechas, sin RUT.
select set_config('test.code', (select code from public.residence_certificates where folio = 1), true);
set local role anon;
select set_config('request.jwt.claims', '', true);
select is(
  (select names from public.verify_residence_certificate(current_setting('test.code'))),
  '{Ana Demo,Beto Demo}'::text[], 'verifica sin sesión con los nombres'
);
select ok(
  (select to_jsonb(v)::text not like '%11111111%' from public.verify_residence_certificate(current_setting('test.code')) v),
  'la verificación no muestra el RUT'
);
select is(
  (select count(*)::int from public.verify_residence_certificate('no-existe')), 0, 'un código inventado no responde'
);

-- * Con el logo de la administración cargado, la emisión lo entrega para el PDF.
set local role authenticated;
select pg_temp.login('3');
select public.set_certificate_logo(encode('\x89504e470d0a'::bytea, 'base64'), 200, 80);
select is((select width from public.certificate_logo_preview()), 200, 'la administración ve el logo cargado');
select pg_temp.login('1');
select is(
  (select logo_base64 from public.issue_residence_certificate('00000000-0000-0000-0000-0000000000a1',
    '{00000000-0000-0000-0000-0000000000b1}', null)),
  encode('\x89504e470d0a'::bytea, 'base64'), 'quien emite recibe el logo de la administración'
);

select * from finish();
rollback;
