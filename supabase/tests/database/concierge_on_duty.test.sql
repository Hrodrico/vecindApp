-- * Tests de "En la caseta" (pgTAP): los vecinos ven el primer nombre y la foto de quien está de turno y de quienes
-- * ingresaron hoy, solo con la sección encendida; la foto la carga la gestión y nadie más ve las demás.
begin;
select plan(29);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro');
insert into public.community_settings (community_id, enabled_toggles) values
  ('test-condo', '{conciergeShift}'), ('otro-condo', '{conciergeShift,conciergeOnDuty}');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rita Vecina', 'rita@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Ana Admin', 'ana@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Caseta 2', 'caseta2@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'otro-condo', 'Olga Ajena', 'olga@demo.invalid', 'admin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rita@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'olga@demo.invalid');
insert into public.concierges (id, community_id, rut, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '12345678-5', 'Juan Carlos', 'Pérez'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '11111111-1', 'Ana', 'Soto');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- * La foto: solo la gestión, y solo en la carpeta de ese conserje.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select throws_ok(
  $$select public.set_concierge_photo('00000000-0000-0000-0000-0000000000d1', 'test-condo/00000000-0000-0000-0000-0000000000d1/f1.webp')$$,
  '42501', null, 'un vecino no cambia la foto'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('concierges', 'test-condo/00000000-0000-0000-0000-0000000000d1/f0.webp')$$,
  '42501', null, 'ni sube archivos'
);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c5');
select throws_ok(
  $$select public.set_concierge_photo('00000000-0000-0000-0000-0000000000d1', 'otro-condo/00000000-0000-0000-0000-0000000000d1/f1.webp')$$,
  'P0002', null, 'la administración de otra comunidad, tampoco'
);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values
    ('concierges', 'test-condo/00000000-0000-0000-0000-0000000000d1/f1.webp'),
    ('concierges', 'test-condo/00000000-0000-0000-0000-0000000000d2/f2.webp')$$,
  'la administración sube las fotos'
);
select is(
  public.set_concierge_photo('00000000-0000-0000-0000-0000000000d1', 'test-condo/00000000-0000-0000-0000-0000000000d1/f1.webp'),
  null, 'la primera foto no reemplaza a ninguna'
);
select is(
  public.set_concierge_photo('00000000-0000-0000-0000-0000000000d2', 'test-condo/00000000-0000-0000-0000-0000000000d2/f2.webp'),
  null, 'cada uno con la suya'
);
select throws_ok(
  $$select public.set_concierge_photo('00000000-0000-0000-0000-0000000000d2', 'test-condo/00000000-0000-0000-0000-0000000000d1/f1.webp')$$,
  '23514', null, 'la ruta debe ser la de ese conserje'
);

-- * Titular o reemplazo.
select lives_ok(
  $$select public.update_concierge('00000000-0000-0000-0000-0000000000d2', '11111111-1', 'Ana', 'Soto')$$,
  'sin tipo (la versión anterior de la app) se edita igual'
);
select is((select kind from public.list_concierges() where rut = '11111111-1'), 'regular', 'y conserva el que tenía');
select lives_ok(
  $$select public.create_concierge('22222222-2', 'Luis', 'Mora', 'replacement')$$, 'se crea como reemplazo'
);
select throws_ok(
  $$select public.create_concierge('33333333-3', 'Eva', 'Ríos', 'jefe')$$, '23514', null, 'otro tipo no existe'
);

-- * Empiezan un turno: Juan y, sin que él lo termine, Pedro; Ana, hace dos días.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select ok(
  (public.start_concierge_shift('00000000-0000-0000-0000-0000000000d1', '1234') ->> 'ok')::boolean, 'Juan empieza'
);
select ok(
  (public.register_concierge_replacement('44444444-4', 'pedro', 'vera', '1234') ->> 'ok')::boolean,
  'Pedro se registra en la caseta'
);
reset role;
select is((select kind from public.concierges where rut = '44444444-4'), 'replacement', 'y queda como reemplazo');
select isnt(
  (select ended_at from public.concierge_shifts where concierge_id = '00000000-0000-0000-0000-0000000000d1'), null,
  'al identificarse Pedro, el turno que Juan dejó abierto se cierra'
);
insert into public.concierge_shifts (community_id, concierge_id, person_id, started_at, ends_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b4',
   now() - interval '48 hours', now() - interval '36 hours');

-- * Apagada la sección, el vecino no ve nada.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select is_empty($$select * from public.concierges_on_duty()$$, 'apagada, no se ve a nadie');
select is(
  public.concierge_photo_path('00000000-0000-0000-0000-0000000000d1'), null, 'ni su foto'
);

-- * La enciende la administración, no un vecino.
select throws_ok($$select public.set_toggle_enabled('conciergeOnDuty', true)$$, '42501', null, 'un vecino no la enciende');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select lives_ok($$select public.set_toggle_enabled('conciergeOnDuty', true)$$, 'la administración, sí');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select results_eq(
  $$select first_name, kind, on_duty_until is not null from public.concierges_on_duty() order by first_name$$,
  $$values ('Juan'::text, 'regular'::text, false), ('Pedro'::text, 'replacement'::text, true)$$,
  'solo el primer nombre: Pedro de turno y Juan, que vino hoy; quien vino antes de ayer no aparece'
);
select is(
  (select count(*) from storage.objects where bucket_id = 'concierges'), 1::bigint,
  'y solo el archivo de quien aparece en la tarjeta'
);
select is(
  public.concierge_photo_path('00000000-0000-0000-0000-0000000000d2'), null, 'la foto de los demás, no'
);
select is_empty($$select * from public.list_concierges()$$, 'ni la lista con los RUT');

-- * Vuelve Juan: queda solo él de turno. La caseta de otra cuenta no se toca.
reset role;
insert into public.concierge_shifts (community_id, concierge_id, person_id, ends_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b6', now() + interval '1 hour');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select ok((public.start_concierge_shift('00000000-0000-0000-0000-0000000000d1', '1234') ->> 'ok')::boolean, 'Juan vuelve');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select results_eq(
  $$select first_name from public.concierges_on_duty() where on_duty_until is not null order by first_name$$,
  $$values ('Ana'::text), ('Juan'::text)$$,
  'cierra el de Pedro, no el de otra cuenta de conserjería'
);
select is(
  (select on_duty_until from public.concierges_on_duty() where first_name = 'Pedro'), null, 'Pedro ya terminó, pero se ve'
);

-- * De otra comunidad no se ve nada.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c5');
select is_empty($$select * from public.concierges_on_duty()$$, 'otra comunidad no los ve');

-- * Apagado el conserje de turno, tampoco se muestra.
reset role;
update public.community_settings set enabled_toggles = '{conciergeOnDuty}' where community_id = 'test-condo';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select is_empty($$select * from public.concierges_on_duty()$$, 'sin conserje de turno no hay a quién mostrar');

-- * Un archivo que ya no es la foto de nadie lo barre el cron.
reset role;
update public.concierges set photo_path = null where id = '00000000-0000-0000-0000-0000000000d2';
update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'concierges';
select results_eq(
  $$select name from public.orphan_photo_files() where bucket_id = 'concierges'$$,
  $$values ('test-condo/00000000-0000-0000-0000-0000000000d2/f2.webp'::text)$$,
  'solo el archivo sin conserje queda para borrar'
);

select * from finish();
rollback;
