-- * Tests del conserje de turno (pgTAP): la caseta identifica al conserje con su PIN, cada acción queda marcada
-- * con el turno (cabecera x-concierge-shift) solo si es de la misma cuenta, el PIN se bloquea tras 5 intentos,
-- * el reemplazo queda pendiente y avisa a la gestión, y el comité gestiona solo si lo habilitan.
begin;
select plan(31);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id, enabled_toggles) values ('test-condo', '{}');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rita Vecina', 'rita@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Comité', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Ana Admin', 'ana@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Caseta 2', 'caseta2@demo.invalid', 'concierge');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rita@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'caseta2@demo.invalid');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- * Lo que hace la app en cada petición: envía el turno del equipo en la cabecera.
create function pg_temp.with_shift(p_shift text) returns void language sql as $$
  select set_config('request.headers', json_build_object('x-concierge-shift', p_shift)::text, true);
$$;

-- * Las tablas no se leen como authenticated: el test busca el id del conserje con los permisos del dueño.
create function pg_temp.concierge_id(p_rut text) returns uuid language sql security definer as $$
  select id from public.concierges where rut = p_rut;
$$;

-- * Gestión: la administración carga a un conserje; el nombre queda con mayúscula inicial.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select lives_ok($$select public.create_concierge('12345678-5', 'JUAN carlos', 'pérez')$$, 'la administración carga a un conserje');
select results_eq(
  $$select first_name, last_name, status, has_pin from public.list_concierges()$$,
  $$values ('Juan Carlos'::text, 'Pérez'::text, 'approved'::text, false)$$,
  'con mayúscula inicial, aprobado y sin PIN'
);
select throws_ok(
  $$select public.create_concierge('12345678-5', 'Otro', 'Nombre')$$, '23505', null, 'el RUT no se repite'
);

-- * El comité no gestiona, salvo que la administración lo habilite.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select throws_ok($$select public.create_concierge('11111111-1', 'Ana', 'Soto')$$, '42501', null, 'el comité no, por defecto');
select is_empty($$select * from public.list_concierges()$$, 'ni ve la lista');
reset role;
update public.community_settings set enabled_toggles = '{conciergeCommitteeManage}' where community_id = 'test-condo';
set local role authenticated;
select lives_ok($$select public.create_concierge('11111111-1', 'Ana', 'Soto')$$, 'habilitado, el comité carga conserjes');

-- * La caseta: con el interruptor apagado no hay a quién identificar.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select is_empty($$select * from public.concierge_roster()$$, 'apagado, la caseta no ve la lista');
select throws_ok(
  $$select public.start_concierge_shift(pg_temp.concierge_id('12345678-5'), '1234')$$,
  '42501', null, 'ni abre un turno'
);
reset role;
update public.community_settings set enabled_toggles = '{conciergeCommitteeManage,conciergeShift}' where community_id = 'test-condo';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select results_eq(
  $$select name, has_pin from public.concierge_roster()$$,
  $$values ('Ana Soto'::text, false), ('Juan Carlos Pérez'::text, false)$$,
  'encendido, la caseta ve los nombres (sin RUT)'
);

-- * Primera vez: el PIN que escribe queda como el suyo.
select is(
  (public.start_concierge_shift(pg_temp.concierge_id('12345678-5'), '1234') ->> 'ok')::boolean,
  true, 'Juan crea su PIN y empieza el turno'
);
select is(
  public.start_concierge_shift(pg_temp.concierge_id('12345678-5'), '12') ->> 'message',
  'El PIN no tiene el largo correcto.', 'el PIN tiene el largo de la comunidad'
);
select is(
  public.start_concierge_shift(pg_temp.concierge_id('12345678-5'), '9999') ->> 'message',
  'PIN incorrecto.', 'un PIN incorrecto no abre el turno'
);
reset role;
select ok(
  (select pin_hash <> '1234' and failed_attempts = 1 from public.concierge_pins
    where concierge_id = pg_temp.concierge_id('12345678-5')),
  'el PIN se guarda cifrado y cuenta el intento fallido'
);

-- * Cinco intentos fallidos lo bloquean, aunque después escriba el correcto.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select public.start_concierge_shift(pg_temp.concierge_id('12345678-5'), '9999')
from generate_series(1, 4);
select matches(
  public.start_concierge_shift(pg_temp.concierge_id('12345678-5'), '1234') ->> 'message',
  '^PIN bloqueado', 'tras 5 intentos fallidos, el PIN se bloquea'
);
reset role;
update public.concierge_pins set locked_until = null;

-- * Con el turno abierto, la visita queda marcada con el conserje; la vivienda no lo puede leer.
create temp table shift as select null::text as id;
grant all on shift to authenticated;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
update shift set id = public.start_concierge_shift(pg_temp.concierge_id('12345678-5'), '1234') ->> 'shiftId';
select pg_temp.with_shift((select id from shift));
select results_eq(
  $$select name from public.current_concierge_shift()$$, $$values ('Juan Carlos Pérez'::text)$$,
  'el equipo sabe quién está de turno'
);
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, foreign_id, parking)
values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Lucía', 'Gómez', 'AAB123456', 'none');
select public.register_visitor_exit((select id from public.visitor_entries limit 1));
reset role;
select results_eq(
  $$select entry_concierge_id = c.id, exit_concierge_id = c.id from public.visitor_entries, public.concierges c
    where c.rut = '12345678-5'$$,
  $$values (true, true)$$,
  'el ingreso y la salida quedan con el conserje de turno'
);
select ok(
  (select bool_and(actor_concierge_id = pg_temp.concierge_id('12345678-5'))
    from public.audit_log where table_name = 'visitor_entries'),
  'y la auditoría también'
);

-- * Otra cuenta no puede usar ese turno; sin cabecera, la acción queda sin identificar.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c6');
select is_empty($$select * from public.current_concierge_shift()$$, 'el turno de otra cuenta no sirve');
select pg_temp.with_shift('no-es-un-uuid');
select is_empty($$select * from public.current_concierge_shift()$$, 'un valor inventado se ignora');
insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, foreign_id, parking)
values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Mario', 'Ruiz', 'AAB654321', 'none');
reset role;
select is(
  (select entry_concierge_id from public.visitor_entries where first_name = 'Mario'), null,
  'sin turno, la visita queda sin identificar'
);

-- * Cambiar de conserje cierra el turno de este equipo.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select pg_temp.with_shift((select id from shift));
select public.end_concierge_shift();
select is_empty($$select * from public.current_concierge_shift()$$, 'cerrado, ya no hay conserje de turno');

-- * Un reemplazo se registra en la caseta: trabaja de inmediato como pendiente y avisa a la gestión.
select is(
  (public.register_concierge_replacement('22222222-2', 'pedro', 'ROJAS', '4321') ->> 'ok')::boolean,
  true, 'el reemplazo se registra y empieza su turno'
);
select is(
  public.register_concierge_replacement('22222222-2', 'Pedro', 'Rojas', '4321') ->> 'message',
  'Ya estás registrado: elige tu nombre en la lista.', 'con el mismo RUT no se registra dos veces'
);
reset role;
select results_eq(
  $$select person_id, data ->> 'name' from public.notifications
    where kind = 'concierge-pending' and community_id = 'test-condo' order by person_id$$,
  $$values ('00000000-0000-0000-0000-0000000000b2'::uuid, 'Pedro Rojas'), ('00000000-0000-0000-0000-0000000000b3'::uuid, 'Pedro Rojas')$$,
  'avisa a la administración y al comité habilitado'
);

-- * La gestión lo aprueba o lo rechaza; rechazado, su turno se cierra.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select public.review_concierge((select id from public.list_concierges() where rut = '22222222-2'), false);
reset role;
select is(
  (select count(*)::int from public.concierge_shifts s join public.concierges c on c.id = s.concierge_id
    where c.rut = '22222222-2' and s.ended_at is null),
  0, 'rechazado, su turno abierto se cierra'
);

-- * Configuración del turno: solo la administración; cambiar el largo del PIN borra los PIN que había.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select throws_ok(
  $$select public.set_concierge_settings(6, '{08:00,20:00}')$$, '42501', null, 'el comité no cambia la configuración'
);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select public.set_concierge_settings(6, '{20:00,08:00,08:00}');
reset role;
select ok(
  (select concierge_pin_length = 6 and concierge_shift_times = '{08:00,20:00}'::time[]
     and not exists (
       select 1 from public.concierge_pins p join public.concierges c on c.id = p.concierge_id
       where c.community_id = 'test-condo'
     )
   from public.community_settings where community_id = 'test-condo'),
  'otro largo borra los PIN; los horarios quedan ordenados y sin repetir'
);

-- * Nombre del personal de la caseta: lo elige la administración; el comité no lo cambia.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
update public.community_settings set booth_term = 'guard' where community_id = 'test-condo';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select is(
  (select booth_term from public.community_settings where community_id = 'test-condo'),
  'concierge',
  'el comité no cambia el nombre del personal de la caseta'
);
update public.community_settings set booth_term = 'guard' where community_id = 'test-condo';
select throws_ok(
  $$update public.community_settings set booth_term = 'portero' where community_id = 'test-condo'$$,
  '23514', null, 'solo conserje o guardia'
);
reset role;
select is(
  (select booth_term from public.community_settings where community_id = 'test-condo'),
  'guard',
  'la administración lo cambia a guardia'
);

-- * Nadie lee las tablas directamente: ni la caseta ve el PIN.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select throws_ok($$select * from public.concierge_pins$$, '42501', null, 'nadie lee los PIN');

select * from finish();
rollback;
