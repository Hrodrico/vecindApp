-- * Tests de los turnos de la caseta (pgTAP): los del período, con su hora real, y solo para la administración. Se
-- * revierte al final.
begin;
select plan(9);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro');
insert into public.community_settings (community_id) values ('test-condo'), ('otro-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'sh-ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'sh-beto@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'sh-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'sh-admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'otro-condo', 'Otra caseta', 'sh-otra@demo.invalid', 'concierge');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'sh-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'sh-beto@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'sh-caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'sh-admin@demo.invalid');
insert into public.concierges (id, community_id, rut, first_name, last_name, kind) values
  ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '11111111-1', 'Rosa', 'Pérez', 'regular'),
  ('00000000-0000-0000-0000-0000000000e2', 'test-condo', '22222222-2', 'Luis', 'Soto', 'replacement'),
  ('00000000-0000-0000-0000-0000000000e3', 'otro-condo', '11111111-1', 'Otro', 'Conserje', 'regular');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;
create function pg_temp.november() returns setof record language sql as $$
  select h.first_name, h.kind, h.started_at, h.ended_at
  from public.concierge_shift_history('2026-11-01 00:00-03', '2026-12-01 00:00-03') h;
$$;

insert into public.concierge_shifts (community_id, concierge_id, person_id, started_at, ends_at, ended_at) values
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b4',
   '2026-10-31 20:00-03', '2026-11-01 08:00-03', null),
  ('test-condo', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b4',
   '2026-11-01 08:10-03', '2026-11-01 20:00-03', '2026-11-01 19:30-03'),
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b4',
   '2026-11-01 00:00-03', '2026-11-01 08:00-03', null),
  ('test-condo', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b4',
   '2026-12-01 00:00-03', '2026-12-01 08:00-03', null),
  ('otro-condo', '00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000b6',
   '2026-11-02 08:00-03', '2026-11-02 20:00-03', null);

set local role authenticated;
select pg_temp.login('5');
select results_eq(
  'select * from pg_temp.november() as t(first_name text, kind text, started_at timestamptz, ended_at timestamptz)',
  $$values ('Rosa', 'regular', '2026-11-01 00:00-03'::timestamptz, null::timestamptz),
           ('Luis', 'replacement', '2026-11-01 08:10-03'::timestamptz, '2026-11-01 19:30-03'::timestamptz)$$,
  'los que empezaron en el período, en orden y con su hora real; ni los de otro condominio'
);
select is(public.first_concierge_shift_at(), '2026-10-31 20:00-03'::timestamptz, 'y desde cuándo hay registro');

-- * Quién ve.
select pg_temp.login('1');
select is((select count(*)::int from public.concierge_shift_history('2026-10-01', '2027-01-01')), 0, 'una vecina no los ve');
select is(public.first_concierge_shift_at(), null, 'ni desde cuándo hay');
select pg_temp.login('2');
select is((select count(*)::int from public.concierge_shift_history('2026-10-01', '2027-01-01')), 0, 'el comité no los ve');
reset role;
update public.community_settings set enabled_toggles = enabled_toggles || '{conciergeShift,conciergeCommitteeManage}'
  where community_id = 'test-condo';
set local role authenticated;
select is(
  (select count(*)::int from public.concierge_shift_history('2026-10-01', '2027-01-01')), 0,
  'tampoco el comité que gestiona a los conserjes'
);
select pg_temp.login('4');
select is((select count(*)::int from public.concierge_shift_history('2026-10-01', '2027-01-01')), 0, 'la conserjería no los ve');
reset role;
select ok(
  not has_function_privilege('anon', 'public.concierge_shift_history(timestamptz, timestamptz)', 'execute'),
  'sin sesión no se puede llamar'
);
select ok(not has_function_privilege('anon', 'public.first_concierge_shift_at()', 'execute'), 'ninguna de las dos');

select * from finish();
rollback;
