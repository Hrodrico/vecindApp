-- * Tests de la fecha de último ingreso (pgTAP): solo la ve el super administrador, y solo de su condominio.
begin;
select plan(4);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Super Demo', 'super@demo.invalid', 'superadmin'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Admin Demo', 'admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Conserje Demo', 'conserje@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b4', 'otro-condo', 'Otra Demo', 'otra@demo.invalid', 'admin');
-- * El trigger de auth.users vincula cada cuenta con su persona por el correo. Conserjería nunca ingresó.
insert into auth.users (id, email, last_sign_in_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'super@demo.invalid', '2026-12-01 10:00+00'),
  ('00000000-0000-0000-0000-0000000000c2', 'admin@demo.invalid', '2026-12-02 21:14+00'),
  ('00000000-0000-0000-0000-0000000000c4', 'otra@demo.invalid', '2026-12-02 08:00+00');

set local role authenticated;

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select results_eq(
  $$select person_id, last_sign_in_at from public.people_last_sign_in() order by person_id$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid, '2026-12-01 10:00+00'::timestamptz),
           ('00000000-0000-0000-0000-0000000000b2'::uuid, '2026-12-02 21:14+00'::timestamptz)$$,
  'el super administrador ve el último ingreso de quienes ya entraron a su condominio'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select is_empty($$select * from public.people_last_sign_in()$$, 'la administración no lo ve');

set local role anon;
select throws_ok($$select * from public.people_last_sign_in()$$, '42501', null, 'sin sesión no se puede llamar');

reset role;
select is(
  (select count(*) from public.people_last_sign_in())::int, 0,
  'fuera de una sesión (sin condominio) tampoco entrega nada'
);

select * from finish();
rollback;
