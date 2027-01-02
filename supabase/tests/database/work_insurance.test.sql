-- * Tests de la mutual del personal (pgTAP): solo la cambia la administración. Se revierte al final.
begin;
select plan(4);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'wi-beto@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'wi-admin@demo.invalid', 'admin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c2', 'wi-beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'wi-admin@demo.invalid');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

set local role authenticated;
select pg_temp.login('2');
update public.community_settings set work_insurance_name = 'Otra' where community_id = 'test-condo';
select is((select work_insurance_name from public.community_settings where community_id = 'test-condo'), null,
  'el comité no la cambia');

select pg_temp.login('5');
update public.community_settings set work_insurance_name = 'Mutual Demo', work_insurance_emergency = '1400'
  where community_id = 'test-condo';
select is((select work_insurance_name from public.community_settings where community_id = 'test-condo'), 'Mutual Demo',
  'la administración la guarda');
select lives_ok(
  $$ update public.community_settings set work_insurance_name = null where community_id = 'test-condo' $$,
  'y la puede quitar');
select throws_ok(
  $$ update public.community_settings set work_insurance_phone = '  ' where community_id = 'test-condo' $$,
  '23514', null, 'un dato vacío no se guarda');

select * from finish();
rollback;
