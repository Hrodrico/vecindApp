-- * Tests de la huella de cada conserje (pgTAP): la caseta pide un QR (solicitud de un solo uso que vence), solo la
-- * cuenta que lo pidió ve el resultado, solo el servidor (service_role) completa el registro o la identificación,
-- * la gestión quita la huella y la cuenta de conserjería no entra con passkey.
begin;
select plan(27);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id, enabled_toggles) values ('test-condo', '{conciergeShift}');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rita Vecina', 'rita@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Comité', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Ana Admin', 'ana@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Caseta 2', 'caseta2@demo.invalid', 'concierge');
update public.people set committee_responsible = true where role = 'committee';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rita@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'caseta2@demo.invalid');
insert into public.concierges (id, community_id, rut, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '12345678-5', 'Juan', 'Pérez');

create function pg_temp.act_as(p_user text, p_amr text default 'otp') returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', p_user, 'role', 'authenticated', 'aal', 'aal1',
      'amr', json_build_array(json_build_object('method', p_amr))
    )::text,
    true
  );
$$;

create function pg_temp.with_shift(p_shift text) returns void language sql as $$
  select set_config('request.headers', json_build_object('x-concierge-shift', p_shift)::text, true);
$$;

-- * Lo que viaja entre perfiles: el turno y el id de cada solicitud (el QR).
create temp table ids (key text primary key, value text);
grant all on ids to authenticated, service_role;
create function pg_temp.id(p_key text) returns text language sql as $$
  select value from ids where key = p_key;
$$;

-- * Apagada, la caseta no pide QR.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select is(
  public.create_concierge_passkey_request('00000000-0000-0000-0000-0000000000d1', 'verify') ->> 'message',
  'La huella está apagada: usa tu PIN.', 'apagada, no hay QR'
);
reset role;
update public.community_settings set enabled_toggles = '{conciergeShift,conciergeFingerprint}';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');

select is(
  public.create_concierge_passkey_request('00000000-0000-0000-0000-0000000000d1', 'verify') ->> 'message',
  'Aún no registras tu huella: usa tu PIN.', 'sin huella registrada, no hay QR para identificarse'
);
select is(
  public.create_concierge_passkey_request('00000000-0000-0000-0000-0000000000d1', 'register') ->> 'message',
  'Identifícate con tu PIN antes de registrar tu huella.', 'para registrarla, primero se identifica con su PIN'
);

-- * Con su PIN, Juan pide el QR para registrar su huella.
insert into ids
select 'shift', public.start_concierge_shift('00000000-0000-0000-0000-0000000000d1', '1234') ->> 'shiftId';
select pg_temp.with_shift(pg_temp.id('shift'));
insert into ids
select 'register', public.create_concierge_passkey_request('00000000-0000-0000-0000-0000000000d1', 'register') ->> 'id';
select isnt(pg_temp.id('register'), null, 'de turno, pide el QR para registrar su huella');
select is(
  public.concierge_passkey_request_status(pg_temp.id('register')::uuid) ->> 'status',
  'pending', 'la caseta espera la huella'
);

-- * Otra cuenta de la caseta no ve la solicitud, ni nadie completa desde la API.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c6');
select is(
  public.concierge_passkey_request_status(pg_temp.id('register')::uuid) ->> 'status',
  'expired', 'otra cuenta no ve la solicitud'
);
select throws_ok(
  $$select public.complete_concierge_passkey_registration(pg_temp.id('register')::uuid, 'cred-1', 'key', 0, '{}')$$,
  '42501', null, 'la caseta no completa un registro por la API'
);
select throws_ok(
  $$select public.concierge_passkey_request(pg_temp.id('register')::uuid)$$,
  '42501', null, 'ni lee el desafío'
);
reset role;
set local role anon;
select throws_ok(
  $$select public.concierge_passkey_request(pg_temp.id('register')::uuid)$$,
  '42501', null, 'el celular sin sesión tampoco: lo pide el servidor'
);
reset role;

-- * El servidor, tras verificar la firma, guarda la llave pública.
set local role service_role;
select is(
  public.concierge_passkey_request(pg_temp.id('register')::uuid) ->> 'firstName',
  'Juan', 'el servidor lee la solicitud (el primer nombre, sin RUT)'
);
select lives_ok(
  $$select public.complete_concierge_passkey_registration(pg_temp.id('register')::uuid, 'cred-1', 'key', 0, '{hybrid}')$$,
  'el servidor registra la huella'
);
select throws_ok(
  $$select public.complete_concierge_passkey_registration(pg_temp.id('register')::uuid, 'cred-2', 'key', 0, '{}')$$,
  'P0002', null, 'un QR sirve una sola vez'
);
reset role;

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select is(
  public.concierge_passkey_request_status(pg_temp.id('register')::uuid) ->> 'status',
  'done', 'la caseta ve que quedó registrada'
);
select results_eq(
  $$select has_passkey from public.concierge_roster()$$, $$values (true)$$, 'la lista de la caseta lo sabe'
);

-- * Identificarse: la caseta pide el QR sin turno abierto.
select public.end_concierge_shift();
select pg_temp.with_shift('');
insert into ids
select 'verify', public.create_concierge_passkey_request('00000000-0000-0000-0000-0000000000d1', 'verify') ->> 'id';
reset role;
set local role service_role;
select throws_ok(
  $$select public.complete_concierge_passkey_verification(pg_temp.id('verify')::uuid, 'otra', 1)$$,
  '42501', null, 'otra credencial no abre su turno'
);
insert into ids
select 'verified', public.complete_concierge_passkey_verification(pg_temp.id('verify')::uuid, 'cred-1', 1) ->> 'shiftId';
select isnt(pg_temp.id('verified'), null, 'su huella abre el turno');
reset role;
select ok(
  (select person_id = '00000000-0000-0000-0000-0000000000b4' and ended_at is null
    from public.concierge_shifts where id = pg_temp.id('verified')::uuid),
  'el turno es de la cuenta que mostró el QR'
);
select ok(
  (select sign_count = 1 and last_used_at is not null from public.concierge_passkeys),
  'el contador avanza y queda el último uso'
);

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select is(
  public.concierge_passkey_request_status(pg_temp.id('verify')::uuid) ->> 'shiftId',
  pg_temp.id('verified'), 'la caseta recoge su turno'
);

-- * Un QR vencido no sirve.
insert into ids
select 'late', public.create_concierge_passkey_request('00000000-0000-0000-0000-0000000000d1', 'verify') ->> 'id';
reset role;
update public.concierge_passkey_requests set expires_at = now() - interval '1 second' where id = pg_temp.id('late')::uuid;
set local role service_role;
select throws_ok(
  $$select public.complete_concierge_passkey_verification(pg_temp.id('late')::uuid, 'cred-1', 2)$$,
  'P0002', null, 'un QR vencido no abre el turno'
);
reset role;

-- * La gestión quita la huella; la caseta no.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select throws_ok(
  $$select public.remove_concierge_passkey('00000000-0000-0000-0000-0000000000d1')$$,
  '42501', null, 'la caseta no quita huellas'
);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select results_eq(
  $$select has_passkey from public.list_concierges()$$, $$values (true)$$, 'la gestión ve que tiene huella'
);
select lives_ok(
  $$select public.remove_concierge_passkey('00000000-0000-0000-0000-0000000000d1')$$, 'la administración la quita'
);
select results_eq(
  $$select has_passkey from public.list_concierges()$$, $$values (false)$$, 'vuelve al PIN'
);

-- * El interruptor lo encienden la administración y el super administrador, no el comité.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select throws_ok(
  $$select public.set_toggle_enabled('conciergeFingerprint', false)$$, '42501', null, 'el comité no lo apaga'
);

-- * La cuenta de conserjería no entra con passkey; un vecino sí.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4', 'passkey');
select is(public.current_person_id(), null, 'con passkey, la caseta no lee nada');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1', 'passkey');
select is(
  public.current_person_id(), '00000000-0000-0000-0000-0000000000b1'::uuid, 'un vecino sí entra con passkey'
);

select * from finish();
rollback;
