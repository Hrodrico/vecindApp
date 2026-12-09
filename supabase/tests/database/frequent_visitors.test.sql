-- * Tests de visitas frecuentes (pgTAP): quién pide, visto bueno de la administración, qué ve cada perfil,
-- * límite por vivienda, baja automática al dejar la vivienda, mudanza y borrado por plazo.
begin;
select plan(24);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Dueña Demo', 'fv-duena@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Demo', 'fv-hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Arrendatario Demo', 'fv-arrendatario@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'fv-conserjeria@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'fv-admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Comité Demo', 'fv-comite@demo.invalid', 'committee');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'tenant'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b6', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'fv-duena@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'fv-hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'fv-arrendatario@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'fv-conserjeria@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'fv-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'fv-comite@demo.invalid');

set local role authenticated;

-- * Un residente (puede ser un hijo menor de edad) no pide visitas frecuentes.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a1', 'Ana', 'Pérez', '12345678-5', '', null, '{}')$$,
  '42501', null, 'un residente no pide visitas frecuentes'
);

-- * La propietaria pide una: queda pendiente.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a1', 'Ana', 'Pérez', '12345678-5', '', 'family', '{BBCC12}')$$,
  'la propietaria pide una visita frecuente'
);
select results_eq(
  $$select status::text, requested_by from public.frequent_visitors$$,
  $$values ('pending', '00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'queda pendiente, a su nombre'
);
select throws_ok(
  $$insert into public.frequent_visitors (community_id, unit_id, first_name, last_name, rut, status)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luis', 'Soto', '11111111-1', 'approved')$$,
  '42501', null, 'no se salta el visto bueno escribiendo directo'
);
select throws_ok(
  $$select public.review_frequent_visitor((select id from public.frequent_visitors), true)$$,
  '42501', null, 'ni se aprueba a sí misma'
);

-- * Conserjería no ve las pendientes; el comité no ve el libro.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select is((select count(*) from public.frequent_visitors)::int, 0, 'conserjería no ve las pendientes');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}', true);
select is((select count(*) from public.frequent_visitors)::int, 0, 'el comité no ve el libro');

-- * La administración aprueba.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
select lives_ok(
  $$select public.review_frequent_visitor((select id from public.frequent_visitors), true, 'Bienvenida')$$,
  'la administración la aprueba'
);
select results_eq(
  $$select f.status::text, p.approved from public.frequent_visitors f join public.frequent_visitor_plates p on p.frequent_visitor_id = f.id$$,
  $$values ('approved', true)$$,
  'aprobada con su patente'
);

-- * Una patente nueva espera el visto bueno: conserjería solo ve las aprobadas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$select public.add_frequent_visitor_plate((select id from public.frequent_visitors), 'XXYY11')$$,
  'la propietaria agrega una patente'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select results_eq(
  $$select plate from public.frequent_visitor_plates$$,
  $$values ('BBCC12')$$,
  'conserjería ve la visita aprobada y solo su patente aprobada'
);

-- * Conserjería vincula el ingreso solo con una visita frecuente aprobada de esa vivienda.
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking, frequent_visitor_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'visit', 'Ana', 'Pérez', '12345678-5', 'none',
      (select id from public.frequent_visitors))$$,
  '42501', null, 'no la vincula a otra vivienda'
);
select lives_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking, frequent_visitor_id)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Ana', 'Pérez', '12345678-5', 'none',
      (select id from public.frequent_visitors))$$,
  'registra el ingreso de la visita frecuente'
);

-- * Límite por vivienda y sin repetir a la misma persona.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a1', 'Ana', 'Pérez', '12345678-5', '', null, '{}')$$,
  '23505', null, 'no repite a la misma persona en la vivienda'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
update public.community_settings set frequent_visitors_per_unit = 1 where community_id = 'test-condo';
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a1', 'Luis', 'Soto', '11111111-1', '', null, '{}')$$,
  '23514', null, 'respeta el límite de la vivienda'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
update public.community_settings set frequent_visitors_per_unit = 10 where community_id = 'test-condo';

-- * El arrendatario pide una; al dejar la vivienda, se da de baja sola (la de la propietaria sigue).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select lives_ok(
  $$select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a1', 'Luis', 'Soto', '11111111-1', '', null, '{}')$$,
  'el arrendatario pide una visita frecuente'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
delete from public.unit_members
where person_id = '00000000-0000-0000-0000-0000000000b3' and unit_id = '00000000-0000-0000-0000-0000000000a1';
select results_eq(
  $$select rut, status::text from public.frequent_visitors order by rut$$,
  $$values ('11111111-1', 'removed'), ('12345678-5', 'approved')$$,
  'al dejar la vivienda, sus visitas frecuentes se dan de baja; las de otros siguen'
);

-- * Mudanza: la propietaria pasa a la Casa 2 y se lleva la aprobada; la que no elige se da de baja.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a1', 'Eva', 'Díaz', '22222222-2', '', null, '{}');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}', true);
update public.community_settings set frequent_visitors_per_unit = 1 where community_id = 'test-condo';
select public.request_frequent_visitor('00000000-0000-0000-0000-0000000000a2', 'Teo', 'Ruiz', '33333333-3', '', null, '{}');
select throws_ok(
  $$select public.move_person(
    '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
    '{}', null, array[(select id from public.frequent_visitors where rut = '12345678-5')]
  )$$,
  '23514', null, 'no se lleva más visitas de las que caben en la vivienda nueva'
);
update public.community_settings set frequent_visitors_per_unit = 10 where community_id = 'test-condo';
select lives_ok(
  $$select public.move_person(
    '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
    '{}', null, array[(select id from public.frequent_visitors where rut = '12345678-5')]
  )$$,
  'la administración muda a la propietaria con la visita elegida'
);
select results_eq(
  $$select rut, unit_id, status::text from public.frequent_visitors where rut in ('12345678-5', '22222222-2') order by rut$$,
  $$values
    ('12345678-5', '00000000-0000-0000-0000-0000000000a2'::uuid, 'approved'),
    ('22222222-2', '00000000-0000-0000-0000-0000000000a1'::uuid, 'removed')$$,
  'la elegida pasa aprobada a la vivienda nueva; la otra se da de baja'
);

-- * Quitar acceso es inmediato.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$select public.remove_frequent_visitor((select id from public.frequent_visitors where rut = '12345678-5'))$$,
  'la propietaria da de baja una visita frecuente de su vivienda nueva'
);
select is(
  (select status::text from public.frequent_visitors where rut = '12345678-5'),
  'removed',
  'queda dada de baja de inmediato'
);

-- * Borrado por plazo: las rechazadas y dadas de baja, pasado frequent_visitor_retention_months.
reset role;
update public.frequent_visitors set removed_at = now() - interval '19 months' where rut = '11111111-1';
select is(public.purge_old_frequent_visitors(), 1, 'borra las dadas de baja hace más del plazo');
select is(
  (select count(*) from public.frequent_visitors where status = 'removed')::int,
  2,
  'y conserva las recientes'
);

select * from finish();
rollback;
