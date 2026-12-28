-- * Tests de volver a descargar el certificado (pgTAP): la vivienda ve y descarga sus certificados vigentes, sin
-- * folio nuevo ni aviso; otra vivienda no, y uno vencido tampoco. Se revierte al final.
begin;
select plan(15);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role, rut) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'rd-ana@demo.invalid', 'resident', '11111111-1'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'rd-beto@demo.invalid', 'resident', '22222222-2'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Caro Demo', 'rd-caro@demo.invalid', 'admin', null),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Dani Demo', 'rd-dani@demo.invalid', 'resident', '33333333-3');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'owner_spouse'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b4', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rd-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'rd-beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'rd-caro@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'rd-dani@demo.invalid');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

set local role authenticated;

-- * La administración lo deja listo y Ana emite uno.
select pg_temp.login('3');
select public.set_toggle_enabled('residenceCertificatePdf', true);
select public.save_certificate_settings(
  '53.000.000-0', 'Calle Falsa 123', 'Comuna Demo', 'Administradora Demo', '76.000.000-0', 'Rep Demo', '9.999.999-9', 20
);
select public.set_certificate_signature(encode('\x89504e47'::bytea, 'base64'), 300, 120);
select pg_temp.login('1');
select set_config('test.id', (select id::text from public.issue_residence_certificate(
  '00000000-0000-0000-0000-0000000000a1', '{00000000-0000-0000-0000-0000000000b1}', 'Beca')), true);

-- * Beto, de la misma vivienda, lo ve y lo descarga en otro equipo: mismo folio y sin otro aviso.
select pg_temp.login('2');
select results_eq(
  $$select folio, purpose from public.unit_residence_certificates('00000000-0000-0000-0000-0000000000a1')$$,
  $$values (1, 'Beca'::text)$$,
  'la vivienda ve su certificado vigente'
);
select results_eq(
  format($$select folio, purpose, signature_base64 from public.residence_certificate_document(%L)$$,
    current_setting('test.id')),
  $$values (1, 'Beca'::text, encode('\x89504e47'::bytea, 'base64'))$$,
  'descarga el mismo certificado, con la firma'
);
select pg_temp.login('3');
select is(
  (select next_folio from public.certificate_settings where community_id = 'test-condo'), 2, 'no toma un folio nuevo'
);
select is(
  (select count(*)::int from public.notifications where kind = 'certificate-issued'), 1,
  'la administración tiene un solo aviso: el de la emisión'
);

-- * Otra vivienda no lo ve ni lo descarga.
select pg_temp.login('4');
select is(
  (select count(*)::int from public.unit_residence_certificates('00000000-0000-0000-0000-0000000000a1')), 0,
  'otra vivienda no ve los certificados ajenos'
);
select throws_ok(
  format($$select * from public.residence_certificate_document(%L)$$, current_setting('test.id')),
  '42501', 'Ese certificado no es de tu vivienda.', 'otra vivienda no lo descarga'
);

-- * Dani se cambia a la Casa 1 después de la emisión: no ve los datos de quienes vivían antes.
reset role;
update public.residence_certificates set issued_at = now() - interval '1 day'
where id = current_setting('test.id')::uuid;
-- * La auditoría no deja cambiar created_at a mano.
alter table public.unit_members disable trigger user;
update public.unit_members set created_at = now() - interval '1 year'
where unit_id = '00000000-0000-0000-0000-0000000000a1';
alter table public.unit_members enable trigger user;
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b4', 'tenant');
set local role authenticated;
select pg_temp.login('4');
select is(
  (select count(*)::int from public.unit_residence_certificates('00000000-0000-0000-0000-0000000000a1')), 0,
  'quien llega después no ve los certificados anteriores'
);
select throws_ok(
  format($$select * from public.residence_certificate_document(%L)$$, current_setting('test.id')),
  '42501', 'Ese certificado no es de tu vivienda.', 'ni los descarga'
);

-- * El motivo queda en una línea y la vivienda emite hasta 5 al día (el de ayer no cuenta).
select lives_ok(
  $$select * from generate_series(1, 5) n, lateral public.issue_residence_certificate(
    '00000000-0000-0000-0000-0000000000a1', '{00000000-0000-0000-0000-0000000000b4}', E'Banco\n\nOtro párrafo' || repeat(' ', n))$$,
  'emite 5 en el día'
);
select is(
  (select array_agg(distinct purpose) from public.unit_residence_certificates('00000000-0000-0000-0000-0000000000a1')),
  '{Banco Otro párrafo}'::text[], 'el motivo no agrega párrafos, y ve los que se emitieron desde que llegó'
);
select throws_ok(
  $$select * from public.issue_residence_certificate(
    '00000000-0000-0000-0000-0000000000a1', '{00000000-0000-0000-0000-0000000000b4}', 'Otro')$$,
  '22023', 'Tu vivienda ya emitió 5 certificados hoy, el máximo por día. Puedes volver a descargar los vigentes.',
  'el sexto del día se rechaza'
);
select pg_temp.login('2');
select is(
  (select count(*)::int from public.unit_residence_certificates('00000000-0000-0000-0000-0000000000a1')), 6,
  'quien ya vivía ahí los ve todos'
);

-- * Vencido, ya no se ofrece ni se descarga.
reset role;
update public.residence_certificates set expires_at = now() - interval '1 minute'
where id = current_setting('test.id')::uuid;
set local role authenticated;
select pg_temp.login('1');
select is(
  (select count(*)::int from public.unit_residence_certificates('00000000-0000-0000-0000-0000000000a1')
   where folio = 1), 0,
  'un certificado vencido ya no aparece'
);
select throws_ok(
  format($$select * from public.residence_certificate_document(%L)$$, current_setting('test.id')),
  '22023', 'Ese certificado ya venció: descarga uno nuevo.', 'uno vencido no se vuelve a descargar'
);

-- * Con la sección apagada, tampoco.
select pg_temp.login('3');
select public.set_toggle_enabled('residenceCertificatePdf', false);
select pg_temp.login('1');
select throws_ok(
  format($$select * from public.residence_certificate_document(%L)$$, current_setting('test.id')),
  '42501', 'El certificado en PDF está desactivado.', 'apagada la sección, no se descarga'
);

select * from finish();
rollback;
