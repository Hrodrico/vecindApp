-- * Tests del vínculo cuenta ↔ persona (pgTAP): al crear la cuenta y también al ingresar.
begin;
select plan(5);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Demo', 'vecina@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Vecino Demo', 'antes@demo.invalid', 'resident');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'vecina@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'nuevo@demo.invalid');
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b1'),
  '00000000-0000-0000-0000-0000000000c1'::uuid,
  'la cuenta nueva queda vinculada a la persona con su correo'
);

-- * La administración cambia el correo de una persona a uno que ya tiene cuenta (sin persona).
update public.people set email = 'nuevo@demo.invalid' where id = '00000000-0000-0000-0000-0000000000b2';
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b2'),
  null,
  'al cambiar el correo, la persona queda sin cuenta'
);

update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000000c2';
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b2'),
  '00000000-0000-0000-0000-0000000000c2'::uuid,
  'al ingresar, la cuenta existente se vincula con la persona'
);

-- * Una cuenta ya vinculada no se mueve a otra persona con el mismo correo (ej: otra comunidad).
insert into public.communities (id, name) values ('otro-condo', 'Otro');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b3', 'otro-condo', 'Vecina Otra', 'vecina@demo.invalid', 'resident');
select lives_ok(
  $$update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000000c1'$$,
  'ingresar con una cuenta ya vinculada no falla'
);
select is(
  (select auth_user_id from public.people where id = '00000000-0000-0000-0000-0000000000b3'),
  null,
  'y no se vincula a una segunda persona'
);

select * from finish();
rollback;
