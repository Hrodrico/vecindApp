-- * Tests de las notificaciones (pgTAP): las crea la base en cada evento, cada persona ve y marca solo las suyas,
-- * nadie las crea desde la API, el plazo es 3, 6 o 12 meses y "Avisos por correo" solo lo cambia la administración.
begin;
select plan(32);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');
insert into public.parking_spots (community_id, id, label) values ('test-condo', 'v1', 'Visitas 1');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rita Vecina', 'rita@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Carla Comité', 'carla@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Ana Admin', 'ana@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Caseta', 'caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Sergio Super', 'sergio@demo.invalid', 'superadmin');
-- * El comité de estos tests es responsable: los permisos del comité valen solo para ellos.
update public.people set committee_responsible = true where role = 'committee';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rita@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'carla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'sergio@demo.invalid');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

create function pg_temp.kinds(p_person text) returns text[] language sql as $$
  select coalesce(array_agg(kind order by kind), '{}') from public.notifications where person_id = p_person::uuid;
$$;

-- * Cambio de celular en Mi Perfil: a la administración; a conserjería, solo con la sección encendida.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select public.update_own_phone('9 1234 5678');
reset role;
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b3'), '{contact-change}', 'la administración recibe el cambio de celular');
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b4'), '{}', 'conserjería no, si la sección está apagada');
select results_eq(
  $$select data ->> 'personName', data ->> 'unitLabel', data ->> 'change', data ->> 'value' from public.notifications
    where person_id = '00000000-0000-0000-0000-0000000000b3'$$,
  $$values ('Rita Vecina', 'Casa 1', 'phone', '9 1234 5678')$$,
  'con quién, su vivienda y el dato nuevo'
);
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b1'), '{}', 'nadie se avisa a sí mismo');

update public.community_settings set enabled_toggles = '{contactChangeConcierge}' where community_id = 'test-condo';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
insert into public.vehicles (community_id, unit_id, plate) values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'BBCC12');
reset role;
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b4'), '{contact-change}', 'encendida, conserjería recibe la patente nueva');

-- * Lo que cambia la administración en Vecinos no se avisa.
delete from public.notifications;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
delete from public.vehicles where plate = 'BBCC12';
reset role;
select is((select count(*)::int from public.notifications), 0, 'la administración quita una patente sin avisar a nadie');

-- * RLS: cada persona ve y marca solo las suyas; nadie las crea desde la API.
select set_config('request.jwt.claims', '', true);
insert into public.notifications (community_id, person_id, kind) values
  ('test-condo', '00000000-0000-0000-0000-0000000000b1', 'wall-post'),
  ('test-condo', '00000000-0000-0000-0000-0000000000b2', 'wall-post');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.notifications), 1, 'la vecina ve solo la suya');
select isnt_empty($$update public.notifications set read_at = now() returning 1$$, 'y la marca como leída');
select results_eq(
  $$select count(*)::int from public.notifications where read_at is null$$, $$values (0)$$, 'queda leída'
);
select throws_ok(
  $$insert into public.notifications (community_id, person_id, kind)
    values ('test-condo', '00000000-0000-0000-0000-0000000000b2', 'wall-post')$$,
  '42501', null, 'nadie crea notificaciones'
);
select throws_ok(
  $$update public.notifications set kind = 'cloud-usage'$$, '42501', null, 'ni cambia otra cosa que la lectura'
);
select throws_ok($$delete from public.notifications$$, '42501', null, 'ni las borra');
reset role;
select is(
  (select count(*)::int from public.notifications where person_id = '00000000-0000-0000-0000-0000000000b2' and read_at is null),
  1, 'la del comité sigue sin leer'
);

-- * Muro: "Avisar a todos" llega a todos, también a quien publica, menos a quien silenció el muro.
delete from public.notifications;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select public.set_own_wall_notifications(false);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
insert into public.wall_posts (community_id, title, body, published_at) values ('test-condo', 'Corte de agua', 'Mañana', now());
insert into public.wall_posts (community_id, title, body, published_at, notify) values ('test-condo', 'Fotos', 'Sin aviso', now(), false);
reset role;
select results_eq(
  $$select person_id::text from public.notifications where kind = 'wall-post' order by person_id$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'), ('00000000-0000-0000-0000-0000000000b2'),
    ('00000000-0000-0000-0000-0000000000b3'), ('00000000-0000-0000-0000-0000000000b5')$$,
  'llega a todos, también a quien publica, salvo quien silenció el muro; sin "Avisar a todos", a nadie'
);

-- * La caseta no ve el muro hasta que la administración lo enciende: tampoco recibe sus avisos.
delete from public.notifications;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select public.set_own_wall_notifications(true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
insert into public.wall_posts (community_id, title, body, published_at) values ('test-condo', 'Feria', 'Sábado', now());
select throws_ok(
  $$select public.set_toggle_enabled('conciergeWall', true)$$, '42501', null,
  'el comité no decide si la caseta ve el muro'
);
reset role;
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b4'), '{}', 'sin "Conserjería ve el muro", la caseta no recibe el aviso');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select public.set_toggle_enabled('conciergeWall', true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
insert into public.wall_posts (community_id, title, body, published_at) values ('test-condo', 'Bingo', 'Domingo', now());
reset role;
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b4'), '{wall-post}', 'encendido por la administración, sí');

-- * Reservas: el personal cancela una futura y le llega a quien reservó; liberar una en curso no avisa.
delete from public.notifications;
insert into public.parking_reservations (id, community_id, unit_id, person_id, spot_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000b1', 'v1', now() + interval '1 day', now() + interval '1 day 2 hours'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000b1', 'v1', now() - interval '1 hour', now() + interval '1 hour');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c4');
select public.cancel_parking_reservation('00000000-0000-0000-0000-0000000000d1');
select public.cancel_parking_reservation('00000000-0000-0000-0000-0000000000d2');
reset role;
select results_eq(
  $$select kind, data ->> 'spotId' from public.notifications where person_id = '00000000-0000-0000-0000-0000000000b1'$$,
  $$values ('reservation-cancelled', 'v1')$$,
  'solo la futura cancelada avisa a quien reservó'
);

-- * Mantención: urgente a la administración; cambio de estado y respuesta de la gestión, a quien reportó.
delete from public.notifications;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
insert into public.maintenance_requests (id, community_id, title, category, priority, scope) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', 'Portón trabado', 'portones', 'urgent', 'common');
reset role;
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b3'), '{maintenance-urgent}', 'una urgente avisa a la administración');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select public.change_maintenance_status('00000000-0000-0000-0000-0000000000e1', 'in_progress', 'Ya viene el técnico');
insert into public.maintenance_comments (community_id, request_id, body)
  values ('test-condo', '00000000-0000-0000-0000-0000000000e1', '¿Desde cuándo?');
reset role;
select is(
  pg_temp.kinds('00000000-0000-0000-0000-0000000000b1'), '{maintenance-reply,maintenance-status}',
  'quien reportó recibe el cambio de estado y la respuesta'
);
select results_eq(
  $$select data ->> 'status', data ->> 'note' from public.notifications where kind = 'maintenance-status'$$,
  $$values ('in_progress', 'Ya viene el técnico')$$,
  'con el estado nuevo y la nota'
);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
insert into public.maintenance_comments (community_id, request_id, body)
  values ('test-condo', '00000000-0000-0000-0000-0000000000e1', 'Desde ayer');
reset role;
select is(
  (select count(*)::int from public.notifications where kind = 'maintenance-reply'), 1,
  'lo que escribe quien reportó no genera aviso'
);

-- * Visitas frecuentes: lo que pide la vivienda, a la administración; la revisión, a quien la pidió.
delete from public.notifications;
update public.community_settings set enabled_toggles = '{}' where community_id = 'test-condo';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select set_config('test.visitor', public.request_frequent_visitor(
  '00000000-0000-0000-0000-0000000000a1', 'Marta', 'Soto', '11111111-1', null, null, '{BBCC12}'
)::text, true);
reset role;
select results_eq(
  $$select kind, data ->> 'unitLabel', data ->> 'visitorName' from public.notifications
    where person_id = '00000000-0000-0000-0000-0000000000b3'$$,
  $$values ('frequent-requested', 'Casa 1', 'Marta Soto')$$,
  'el pedido llega a la administración (sin un aviso aparte por su patente)'
);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select public.review_frequent_visitor(current_setting('test.visitor')::uuid, true, 'Bienvenida');
reset role;
select results_eq(
  $$select (data ->> 'approved')::boolean, data ->> 'note' from public.notifications
    where person_id = '00000000-0000-0000-0000-0000000000b1' and kind = 'frequent-reviewed'$$,
  $$values (true, 'Bienvenida')$$,
  'quien la pidió sabe que se aprobó, con la nota'
);
delete from public.notifications;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select public.add_frequent_visitor_plate(current_setting('test.visitor')::uuid, 'DDFF34');
reset role;
select is(
  pg_temp.kinds('00000000-0000-0000-0000-0000000000b3'), '{frequent-plate-requested}',
  'una patente nueva de una aprobada espera el visto bueno de la administración'
);
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select public.remove_frequent_visitor(current_setting('test.visitor')::uuid);
reset role;
select is(
  pg_temp.kinds('00000000-0000-0000-0000-0000000000b3'), '{frequent-plate-requested,frequent-removed}',
  'y la baja también le llega'
);
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000b1'), '{}', 'la vivienda no se avisa a sí misma');

-- * Plazo: 3, 6 o 12 meses (6 por defecto), y se borran pasado el plazo.
select is(
  (select notification_retention_months from public.community_settings where community_id = 'test-condo'), 6,
  'el plazo parte en 6 meses'
);
select throws_ok(
  $$update public.community_settings set notification_retention_months = 18 where community_id = 'test-condo'$$,
  '23514', null, 'un plazo fuera de 3, 6 o 12 se rechaza'
);
update public.notifications set created_at = now() - interval '7 months' where kind = 'frequent-removed';
select is(public.purge_old_notifications(), 1, 'se borran las que pasaron el plazo');

-- * "Avisos por correo": el comité no lo cambia; la administración sí.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select throws_ok($$select public.set_toggle_enabled('emailNotices', false)$$, '42501', null, 'el comité no apaga los correos');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select lives_ok($$select public.set_toggle_enabled('emailNotices', false)$$, 'la administración sí');
reset role;

select * from finish();
rollback;
