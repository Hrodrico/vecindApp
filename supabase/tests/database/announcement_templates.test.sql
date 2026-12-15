-- * Tests de los avisos rápidos (pgTAP): quién los ve, quién los escribe y que no salen del condominio.
begin;
select plan(9);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba'), ('otro-condo', 'Otro');
insert into public.community_settings (community_id) values ('test-condo'), ('otro-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'rap-uno@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Comité Demo', 'rap-comite@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'rap-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'rap-admin@demo.invalid', 'admin');
update public.people set committee_responsible = true where id = '00000000-0000-0000-0000-0000000000b3';
update public.community_settings set enabled_toggles = enabled_toggles || '{committeeAnnouncements}'
where community_id = 'test-condo';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'rap-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'rap-comite@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'rap-caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'rap-admin@demo.invalid');
insert into public.announcement_templates (community_id, kind, title) values ('otro-condo', 'works', 'De otro');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

set local role authenticated;

select pg_temp.login('4');
select lives_ok(
  $$insert into public.announcement_templates (community_id, kind, title, visible_days)
    values ('test-condo', 'service', 'Sala de basura cerrada', 1)$$,
  'la conserjería escribe un aviso rápido'
);
select throws_ok(
  $$insert into public.announcement_templates (community_id, kind, title) values ('otro-condo', 'works', 'x')$$,
  '42501', null, 'nunca en otro condominio'
);
select results_eq(
  $$select title from public.announcement_templates$$, $$values ('Sala de basura cerrada')$$,
  'y solo ve los de su condominio'
);

select pg_temp.login('5');
select lives_ok(
  $$update public.announcement_templates set body = 'Abre mañana, tras el camión.' where title = 'Sala de basura cerrada'$$,
  'la administración lo corrige'
);

select pg_temp.login('3');
select results_eq(
  $$select count(*)::integer from public.announcement_templates$$, $$values (1)$$, 'el comité habilitado lo usa'
);
select throws_ok(
  $$insert into public.announcement_templates (community_id, kind, title) values ('test-condo', 'works', 'x')$$,
  '42501', null, 'pero no lo escribe'
);
delete from public.announcement_templates;

select pg_temp.login('1');
select is_empty($$select 1 from public.announcement_templates$$, 'un vecino no los ve');

reset role;
select results_eq(
  $$select count(*)::integer from public.announcement_templates where community_id = 'test-condo'$$, $$values (1)$$,
  'ni el comité ni un vecino lo borran'
);
select isnt_empty(
  $$select 1 from public.audit_log where table_name = 'announcement_templates' and action = 'UPDATE'$$,
  'cada cambio queda en la auditoría'
);

select * from finish();
rollback;
