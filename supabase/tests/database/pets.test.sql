-- * Tests del censo de mascotas (pgTAP): quién registra y edita, qué ve cada perfil, mascota perdida con su aviso
-- * (y quien lo silenció), fotos, baja y borrado por plazo.
begin;
select plan(30);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role, phone) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Dueña Demo Pérez', 'pet-duena@demo.invalid', 'resident', '9 1111 1111'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Demo', 'pet-hijo@demo.invalid', 'resident', null),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Vecino Demo', 'pet-vecino@demo.invalid', 'resident', null),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'pet-conserjeria@demo.invalid', 'concierge', null),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'pet-admin@demo.invalid', 'admin', null),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Comité Demo', 'pet-comite@demo.invalid', 'committee', null);
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b6', 'other');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'pet-duena@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'pet-hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'pet-vecino@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'pet-conserjeria@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'pet-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'pet-comite@demo.invalid');

set local role authenticated;

-- * Un residente (puede ser menor de edad) no registra mascotas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select throws_ok(
  $$insert into public.pets (community_id, unit_id, name, species)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat')$$,
  '42501', null, 'un residente no registra mascotas'
);

-- * La propietaria registra varias (un gato y dos perros).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.pets (id, community_id, unit_id, name, species, size, national_registry, chip) values
    ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luna', 'dog', 'medium', true, '123456789012345'),
    ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Toby', 'dog', 'small', null, null),
    ('00000000-0000-0000-0000-0000000000d3', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat', null, null, null)$$,
  'la propietaria registra varias mascotas'
);
select throws_ok(
  $$insert into public.pets (community_id, unit_id, name, species, size)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Garfield', 'cat', 'large')$$,
  '23514', null, 'el tamaño es solo de los perros'
);
select throws_ok(
  $$insert into public.pets (community_id, unit_id, name, species, national_registry, chip)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Rocky', 'dog', false, '123456789012345')$$,
  '23514', null, 'el chip solo si está inscrita'
);
select throws_ok(
  $$insert into public.pets (community_id, unit_id, name, species)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', 'Ajena', 'cat')$$,
  '42501', null, 'no registra mascotas en otra vivienda'
);
select lives_ok(
  $$insert into public.pet_photos (community_id, pet_id, storage_path, width, height, sort_order)
    values ('test-condo', '00000000-0000-0000-0000-0000000000d1', 'test-condo/00000000-0000-0000-0000-0000000000d1/a.webp', 800, 600, 0)$$,
  'agrega la foto de su mascota'
);
select lives_ok(
  $$update public.pets set color = 'Café con blanco' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'edita su mascota'
);
select throws_ok(
  $$update public.pets set lost_at = now() where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'no marca perdida escribiendo directo (va por la función)'
);

-- * El residente de la casa las ve pero no las edita; el vecino de otra casa no las ve.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}', true);
select is((select count(*) from public.pets)::int, 3, 'el residente ve las mascotas de su vivienda');
select is_empty(
  $$update public.pets set name = 'Otra' where id = '00000000-0000-0000-0000-0000000000d1' returning id$$,
  'pero no las edita'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select is((select count(*) from public.pets)::int, 0, 'el vecino de otra casa no ve el censo');
select throws_ok(
  $$select public.report_lost_pet('00000000-0000-0000-0000-0000000000d1')$$,
  '42501', null, 'ni reporta perdida una mascota ajena'
);

-- * El personal ve el censo completo.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}', true);
select is((select count(*) from public.pets)::int, 3, 'el comité ve el censo completo');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select is((select count(*) from public.pets)::int, 3, 'conserjería ve el censo completo');

-- * El vecino de la Casa 2 silencia los avisos de mascotas perdidas.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select lives_ok($$select public.set_own_pet_notifications(false)$$, 'un vecino silencia los avisos de mascotas');

-- * La propietaria reporta perdida a Luna: la ven todos y les llega el aviso (también a ella; no a quien lo silenció).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$select public.report_lost_pet('00000000-0000-0000-0000-0000000000d1', 'Se escapó por el portón')$$,
  'la propietaria la reporta perdida'
);
select results_eq(
  $$select lost_contact_name, lost_contact_phone, lost_note from public.pets where id = '00000000-0000-0000-0000-0000000000d1'$$,
  $$values ('Dueña Demo', '9 1111 1111', 'Se escapó por el portón')$$,
  'con su nombre corto y su celular como contacto'
);
reset role;
select results_eq(
  $$select person_id from public.notifications where kind = 'pet-lost' order by person_id$$,
  $$values
    ('00000000-0000-0000-0000-0000000000b1'::uuid),
    ('00000000-0000-0000-0000-0000000000b2'::uuid),
    ('00000000-0000-0000-0000-0000000000b4'::uuid),
    ('00000000-0000-0000-0000-0000000000b5'::uuid),
    ('00000000-0000-0000-0000-0000000000b6'::uuid)$$,
  'el aviso llega a todos, también a quien la reportó, menos a quien lo silenció'
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select results_eq(
  $$select name from public.pets$$,
  $$values ('Luna')$$,
  'mientras está perdida, el resto del condominio la ve (solo a ella)'
);
select is((select count(*) from public.pet_photos)::int, 1, 'y su foto');

-- * La conserjería la marca encontrada: deja de verse para el resto.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}', true);
select lives_ok($$select public.mark_pet_found('00000000-0000-0000-0000-0000000000d1')$$, 'conserjería la marca encontrada');
reset role;
select results_eq(
  $$select person_id from public.notifications where kind = 'pet-found' order by person_id$$,
  $$values
    ('00000000-0000-0000-0000-0000000000b1'::uuid),
    ('00000000-0000-0000-0000-0000000000b2'::uuid),
    ('00000000-0000-0000-0000-0000000000b4'::uuid),
    ('00000000-0000-0000-0000-0000000000b5'::uuid),
    ('00000000-0000-0000-0000-0000000000b6'::uuid)$$,
  'el aviso de que apareció llega a todos, también a quien la marcó, menos a quien lo silenció'
);
select is(
  (select count(*) from public.notifications where kind = 'pet-lost' and data ->> 'resolved' is distinct from 'found')::int,
  0,
  'y los avisos de perdida quedan como encontrada (ya no enlazan a la ficha)'
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}', true);
select is((select count(*) from public.pets)::int, 0, 'encontrada, el resto ya no la ve');

-- * El comité también la reporta y la marca encontrada (a veces le avisan los vecinos).
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}', true);
select lives_ok($$select public.report_lost_pet('00000000-0000-0000-0000-0000000000d1')$$, 'el comité la reporta perdida');
select lives_ok($$select public.mark_pet_found('00000000-0000-0000-0000-0000000000d1')$$, 'y la marca encontrada');

-- * Dar de baja marca la fecha; pasado el plazo se borra con sus fotos.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok(
  $$update public.pets set active = false where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'la propietaria la da de baja'
);
reset role;
update public.pets set deactivated_at = now() - interval '13 months' where id = '00000000-0000-0000-0000-0000000000d1';
select is(public.purge_old_pets(), 1, 'pasados 12 meses se borra');
select is(
  (select count(*) from public.pet_photos where pet_id = '00000000-0000-0000-0000-0000000000d1')::int, 0,
  'con el registro de sus fotos (los archivos los barre el cron)'
);

-- * La carga inicial (npm run db:pets) entra con la clave secreta.
select ok(
  has_table_privilege('service_role', 'public.units', 'select')
    and has_table_privilege('service_role', 'public.pets', 'insert')
    and has_table_privilege('service_role', 'public.pet_photos', 'insert'),
  'la clave secreta puede hacer la carga inicial del censo'
);

select * from finish();
rollback;
