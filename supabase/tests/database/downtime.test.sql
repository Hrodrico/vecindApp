-- * Tests del modo mantención (pgTAP): solo el super administrador lo maneja, el aviso al programarla, una sola a la
-- * vez, encender y apagar, y cancelar la programada con sus avisos.
begin;
select plan(24);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'mant-uno@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'mant-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'mant-admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Super Demo', 'mant-super@demo.invalid', 'superadmin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'mant-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'mant-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'mant-super@demo.invalid');
delete from public.notifications where community_id = 'test-condo';

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

set local role authenticated;

-- * Quién la maneja.
select pg_temp.login('5');
select throws_ok(
  $$select public.schedule_downtime(now() + interval '2 days', now() + interval '2 days 1 hour', 2, null)$$,
  '42501', null, 'la administración no programa una mantención'
);
select throws_ok($$select public.start_downtime(null)$$, '42501', null, 'ni la enciende');
select throws_ok(
  $$insert into public.downtimes (community_id, starts_at) values ('test-condo', now())$$,
  '42501', null, 'nadie escribe la tabla directo'
);

select pg_temp.login('6');
select throws_ok(
  $$select public.schedule_downtime(now() - interval '1 hour', now() + interval '1 hour', 2, null)$$,
  '22023', null, 'no se programa en el pasado'
);
select throws_ok(
  $$select public.schedule_downtime(now() + interval '1 day', now() + interval '3 days', 2, null)$$,
  '22023', null, 'ni por más de 24 horas'
);
select throws_ok(
  $$select public.schedule_downtime(now() + interval '1 day', now() + interval '25 hours', 5, null)$$,
  '22023', null, 'los días de aviso son 1, 2, 3 o 7'
);
select lives_ok(
  $$select public.schedule_downtime(now() + interval '2 days', now() + interval '2 days 1 hour', 2, '  Mejoras  ')$$,
  'el super administrador la programa'
);
select is((select reason from public.downtimes), 'Mejoras', 'el motivo se guarda sin espacios sobrantes');
select throws_ok(
  $$select public.schedule_downtime(now() + interval '3 days', now() + interval '3 days 1 hour', 2, null)$$,
  '23505', null, 'una sola a la vez'
);

-- * El aviso de la campana: a todos, también a quien la programa.
reset role;
select is(
  (select count(*)::integer from public.notifications where kind = 'downtime-scheduled'), 4,
  'avisa en la campana a vecinos, caseta, administración y quien la programa'
);
select is(
  (select count(*)::integer from public.notifications
   where kind = 'downtime-scheduled' and person_id = '00000000-0000-0000-0000-0000000000b6'),
  1, 'el super administrador que la programa recibe su copia'
);
set local role authenticated;

select pg_temp.login('1');
select is((select count(*)::integer from public.downtimes), 0, 'el vecino no lee la tabla (tiene la clave)');
select is(
  (select reason from public.public_downtime('test-condo')), 'Mejoras', 'pero ve la mantención, para el aviso'
);
set local role anon;
select is(
  (select count(*)::integer from public.public_downtime('test-condo')), 1, 'también sin sesión (la página de mantención)'
);
select ok(
  not public.downtime_key_valid('test-condo', 'otra'), 'una clave cualquiera no sirve'
);
set local role authenticated;
select throws_ok($$select public.cancel_downtime()$$, '42501', null, 'pero no la cancela');

-- * Cancelar la programada borra sus avisos.
select pg_temp.login('6');
select throws_ok($$select public.end_downtime()$$, 'P0002', null, 'no se apaga una que aún no empieza');
select ok(
  public.downtime_key_valid('test-condo', (select access_key from public.downtimes)), 'la clave del enlace sirve'
);
select lives_ok($$select public.cancel_downtime()$$, 'se cancela la programada');
reset role;
select is(
  (select count(*)::integer from public.notifications where kind = 'downtime-scheduled'), 0,
  'y se van sus avisos de la campana'
);
set local role authenticated;

-- * Encender y apagar a mano.
select pg_temp.login('6');
select lives_ok($$select public.start_downtime('Migración de la base')$$, 'se enciende al instante');
select throws_ok($$select public.start_downtime(null)$$, '23505', null, 'no se enciende dos veces');
select pg_temp.login('6');
select public.end_downtime();
select is(
  (select count(*)::integer from public.downtimes where ends_at is null or ends_at > now()), 0,
  'al apagarla queda terminada'
);

-- * El recordatorio del día antes, al celular: también a quien la programó. A mediodía en la zona del condominio.
reset role;
delete from public.downtimes where community_id = 'test-condo';
update public.communities
set time_zone = (
  select name from pg_timezone_names
  where name like 'Etc/GMT%' and extract(hour from now() at time zone name) = 12
  limit 1
)
where id = 'test-condo';
-- * `created_by` lo pone la auditoría con la persona de la sesión.
select pg_temp.login('6');
insert into public.downtimes (community_id, starts_at, ends_at, notice_days)
values ('test-condo', now() + interval '1 day', now() + interval '25 hours', 2);
select public.remind_downtimes();
select is(
  (select count(*)::integer from public.notifications n join public.people p on p.id = n.person_id
   where n.kind = 'downtime-reminder' and n.community_id = 'test-condo' and p.role in ('resident', 'superadmin')),
  2, 'el recordatorio llega a los vecinos y a quien la programó'
);

select * from finish();
rollback;
