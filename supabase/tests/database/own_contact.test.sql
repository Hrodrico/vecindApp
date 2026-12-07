-- * Tests de Mi Perfil (pgTAP): cada persona cambia solo su celular y las patentes de la vivienda las
-- * mantienen el propietario, su cónyuge o el arrendatario (no un residente, que puede ser menor de edad).
begin;
select plan(10);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, phone, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Dueña Demo', 'oc-duena@demo.invalid', '9 0000 0001', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Demo', 'oc-hijo@demo.invalid', '9 0000 0002', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Vecino Demo', 'oc-vecino@demo.invalid', '9 0000 0003', 'resident');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner');
insert into public.vehicles (id, community_id, unit_id, plate) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'BBCC12');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'oc-duena@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'oc-hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'oc-vecino@demo.invalid');

set local role authenticated;

-- * La propietaria cambia su celular, solo el suyo y con el formato de la app.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok($$select public.update_own_phone('9 1234 5678')$$, 'cambia su celular');
select throws_ok($$select public.update_own_phone('12345')$$, '22023', null, 'con el formato de la app');
-- * RLS no da error al editar a otra persona: simplemente no cambia ninguna fila.
select results_eq(
  $$with changed as (
      update public.people set phone = '9 8765 4321' where id = '00000000-0000-0000-0000-0000000000b3' returning 1
    ) select count(*)::int from changed$$,
  $$values (0)$$,
  'no cambia el de otra persona'
);
select is(
  (select phone from public.people where id = '00000000-0000-0000-0000-0000000000b1'),
  '9 1234 5678',
  'su celular quedó cambiado'
);

-- * La propietaria agrega y quita las patentes de su vivienda, no las de otra.
select lives_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'DDFF34')$$,
  'agrega una patente a su vivienda'
);
select lives_ok(
  $$delete from public.vehicles where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'quita una patente de su vivienda'
);
select throws_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'GGHH56')$$,
  '42501', null, 'no agrega patentes a otra vivienda'
);

-- * Un residente de la vivienda cambia su celular, pero solo ve las patentes.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select lives_ok($$select public.update_own_phone('9 2222 3333')$$, 'un residente cambia su celular');
select throws_ok(
  $$insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'JJKK78')$$,
  '42501', null, 'pero no agrega patentes'
);
select is(
  (select array_agg(plate) from public.vehicles where unit_id = '00000000-0000-0000-0000-0000000000a1'),
  array['DDFF34'],
  'y sí ve las de su vivienda'
);

select * from finish();
rollback;
