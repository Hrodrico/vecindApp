-- * Tests del aviso de privacidad de los conserjes (pgTAP): lo lee cada uno con su turno abierto, no la cuenta
-- * compartida de la caseta, y la gestión ve cuántos lo leyeron.
begin;
select plan(11);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id, enabled_toggles) values ('test-condo', '{conciergeShift}');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Ana Admin', 'ana@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c3', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid');
insert into public.concierges (id, community_id, rut, first_name, last_name, status) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '12345678-5', 'Juan', 'Pérez', 'approved'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '11111111-1', 'Ana', 'Soto', 'approved');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.with_shift(p_shift text) returns void language sql as $$
  select set_config('request.headers', json_build_object('x-concierge-shift', p_shift)::text, true);
$$;

set local role anon;
select throws_ok($$select public.read_concierge_privacy_notice('v1')$$, '42501', null, 'sin sesión no se deja constancia');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select throws_ok($$select public.read_concierge_privacy_notice('v1')$$, '42501', null, 'la administración no lee por un conserje');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select throws_ok(
  $$select public.read_concierge_privacy_notice('v1')$$, '42501', 'Tu turno se cerró. Identifícate de nuevo.',
  'la caseta sin nadie de turno tampoco'
);
select throws_ok($$select * from public.concierge_privacy_reads$$, '42501', null, 'ni lee la tabla');

select pg_temp.with_shift(
  (public.start_concierge_shift('00000000-0000-0000-0000-0000000000d1', '1234') ->> 'shiftId')
);
select is((select privacy_version from public.current_concierge_shift()), null, 'en su primer turno aún no lo leyó');
select lives_ok($$select public.read_concierge_privacy_notice('v1')$$, 'el conserje de turno deja constancia');
select lives_ok($$select public.read_concierge_privacy_notice('v2')$$, 'y al cambiar el aviso, de la versión nueva');
select is((select privacy_version from public.current_concierge_shift()), 'v2', 'su turno lo sabe');
select results_eq(
  $$select name, privacy_version from public.concierge_roster()$$,
  $$values ('Ana Soto'::text, null::text), ('Juan Pérez'::text, 'v2'::text)$$,
  'el otro conserje, con la misma cuenta, todavía no'
);
select is(
  (select count(*)::integer from public.privacy_notice_summary('v2') where concierge_total > 0), 0,
  'la caseta no ve el resumen'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select is(
  (select row(concierge_read_count, concierge_total)::text from public.privacy_notice_summary('v2')), '(1,2)',
  'la administración ve cuántos conserjes lo leyeron'
);

select * from finish();
rollback;
