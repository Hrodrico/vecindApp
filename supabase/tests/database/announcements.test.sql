-- * Tests de los avisos (pgTAP): quién publica, a quién le llega cada uno, lo perdido que se oculta al cerrarse,
-- * quién ve quién lo leyó, el permiso del comité, el plan y el borrado por plazo.
begin;
select plan(46);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2'),
  ('00000000-0000-0000-0000-0000000000a3', 'test-condo', 'casa-3', 'Casa 3');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Vecina Uno', 'avi-uno@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Vecino Dos', 'avi-dos@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Comité Demo', 'avi-comite@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'avi-caseta@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'avi-admin@demo.invalid', 'admin'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Super Demo', 'avi-super@demo.invalid', 'superadmin');
update public.people set committee_responsible = true where id = '00000000-0000-0000-0000-0000000000b3';
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b3', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'avi-uno@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'avi-dos@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'avi-comite@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'avi-caseta@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'avi-admin@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'avi-super@demo.invalid');
delete from public.notifications where community_id = 'test-condo';

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;
-- * Los ids quedan aquí para usarlos entre perfiles.
create temp table made (name text primary key, id uuid);
grant all on made to authenticated;
create function pg_temp.make(p_name text, p_kind text, p_units uuid[] default '{}', p_push boolean default false)
returns uuid language plpgsql as $$
declare v uuid;
begin
  v := public.create_announcement(p_kind, p_name, '', null, null, null, public.community_today(), p_units, p_push);
  insert into made values (p_name, v);
  return v;
end;
$$;
create function pg_temp.of(p_name text) returns uuid language sql as $$ select id from made where name = p_name $$;

set local role authenticated;

-- * Quién publica.
select pg_temp.login('1');
select throws_ok($$select pg_temp.make('x', 'works')$$, '42501', null, 'un vecino no publica avisos');
select throws_ok(
  $$insert into public.announcements (community_id, kind, title, visible_until, author_role)
    values ('test-condo', 'works', 'x', current_date, 'admin')$$,
  '42501', null, 'ni escribiendo directo en la tabla'
);
select pg_temp.login('3');
select throws_ok($$select pg_temp.make('x', 'works')$$, '42501', null, 'el comité parte sin permiso');

select pg_temp.login('4');
select lives_ok($$select pg_temp.make('luz', 'service', '{}', true)$$, 'la conserjería escribe uno para todos');
select is((select author_role::text from public.announcements where id = pg_temp.of('luz')), 'concierge', 'el perfil sale de la sesión');
select throws_ok(
  $$select public.create_announcement('works', 'x', '', null, null, null, public.community_today() - 1, '{}', false)$$,
  '22023', null, 'no se publica uno ya vencido'
);
select throws_ok(
  $$select public.create_announcement('works', 'x', '', null, null, null, public.community_today(), '{00000000-0000-0000-0000-0000000000ff}', false)$$,
  '22023', null, 'ni para una vivienda que no existe'
);
select lives_ok(
  $$insert into public.announcement_photos (community_id, announcement_id, storage_path, width, height)
    values ('test-condo', pg_temp.of('luz'), 'test-condo/' || pg_temp.of('luz') || '/a.webp', 800, 600)$$,
  'sube una foto a su borrador'
);
select throws_ok(
  $$select public.set_announcement_document(pg_temp.of('luz'), 'otro-condo/x/a.pdf', 'a.pdf', 10)$$,
  '42501', null, 'el documento debe ser de ese aviso'
);
select lives_ok(
  $$select public.set_announcement_document(pg_temp.of('luz'), 'test-condo/' || pg_temp.of('luz') || '/a.pdf', 'a.pdf', 10)$$,
  'deja un documento en su borrador'
);

select pg_temp.login('1');
select is_empty($$select 1 from public.announcements$$, 'el borrador no lo ven los vecinos');
select pg_temp.login('5');
select is_empty($$select 1 from public.announcements$$, 'ni la administración');
select throws_ok($$select public.publish_announcement(pg_temp.of('luz'))$$, '42501', null, 'y solo lo publica quien lo escribió');

select pg_temp.login('4');
select lives_ok($$select public.publish_announcement(pg_temp.of('luz'))$$, 'la conserjería lo publica');
select throws_ok(
  $$insert into public.announcement_photos (community_id, announcement_id, storage_path, width, height, sort_order)
    values ('test-condo', pg_temp.of('luz'), 'test-condo/x/b.webp', 800, 600, 1)$$,
  '42501', null, 'publicado, no cambia sus fotos'
);
reset role;
select is(
  (select count(*)::integer from public.notifications where kind = 'announcement-alert'), 6,
  'avisa a todos, también a quien lo publicó, y llega al celular'
);
select ok(public.is_push_kind('announcement-alert') and not public.is_push_kind('announcement'), 'sin la casilla, no llega al celular');
set local role authenticated;

select pg_temp.login('1');
select is((select count(*)::integer from public.announcements), 1, 'un vecino ve el de todo el condominio');
select is((select count(*)::integer from public.announcement_photos), 1, 'y su foto');

-- * A casas elegidas.
select pg_temp.login('4');
select pg_temp.make('medidor', 'works', '{00000000-0000-0000-0000-0000000000a1,00000000-0000-0000-0000-0000000000a2}');
select public.publish_announcement(pg_temp.of('medidor'));
reset role;
select results_eq(
  $$select p.role::text from public.notifications n join public.people p on p.id = n.person_id
    where n.kind = 'announcement' order by p.id$$,
  $$values ('resident'), ('resident'), ('concierge'), ('admin')$$,
  'avisa a esas casas, a la administración y a quien lo publicó'
);
set local role authenticated;
select pg_temp.login('3');
select is_empty($$select 1 from public.announcements where title = 'medidor'$$, 'otra casa no lo ve');
select is_empty($$select 1 from public.announcement_units$$, 'ni a qué casas llegó');
select pg_temp.login('1');
select is((select count(*)::integer from public.announcement_units), 1, 'cada casa ve solo la suya en la lista');

-- * Lecturas.
select public.mark_announcement_read(pg_temp.of('medidor'));
select public.mark_announcement_read(pg_temp.of('medidor'));
select is((select count(*)::integer from public.announcement_reads), 1, 'abrirlo dos veces es una lectura');
select ok(
  (select read_at is not null from public.notifications where kind = 'announcement'),
  'y marca leída su notificación'
);
select is_empty($$select 1 from public.announcement_read_counts(array[pg_temp.of('medidor')])$$, 'un vecino no ve cuántos lo leyeron');
select pg_temp.login('3');
select public.mark_announcement_read(pg_temp.of('medidor'));
select is_empty($$select 1 from public.announcement_reads$$, 'quien no lo recibe no puede marcarlo');
select pg_temp.login('4');
select results_eq(
  $$select read_units, total_units from public.announcement_read_counts(array[pg_temp.of('medidor')])$$,
  $$values (1, 2)$$, 'quien publica ve cuántas viviendas lo leyeron'
);
select results_eq(
  $$select read_units, total_units from public.announcement_read_counts(array[pg_temp.of('luz')])$$,
  $$values (0, 3)$$, 'de todas, si es para todo el condominio'
);
select is_empty($$select 1 from public.announcement_readers(pg_temp.of('medidor'))$$, 'pero no quiénes');
select pg_temp.login('5');
select is_empty($$select 1 from public.announcement_readers(pg_temp.of('medidor'))$$, 'tampoco la administración');
select pg_temp.login('6');
select results_eq(
  $$select person_name, unit_label from public.announcement_readers(pg_temp.of('medidor'))$$,
  $$values ('Vecina Uno', 'Casa 1')$$, 'el super administrador ve quiénes lo leyeron'
);

-- * Corregir y cerrar.
select pg_temp.login('5');
select lives_ok(
  $$select public.update_announcement(pg_temp.of('medidor'), 'Medición de la luz', '', null, null, null, public.community_today())$$,
  'la administración corrige el de la caseta'
);
select pg_temp.login('1');
select is((select data ->> 'title' from public.notifications where kind = 'announcement'), 'Medición de la luz', 'la campana muestra el título corregido');
select throws_ok($$select public.resolve_announcement(pg_temp.of('luz'), true)$$, '42501', null, 'un vecino no lo cierra');

select pg_temp.login('5');
select pg_temp.make('pase', 'lost_found');
select public.publish_announcement(pg_temp.of('pase'));
select pg_temp.login('4');
select throws_ok(
  $$select public.update_announcement(pg_temp.of('pase'), 'x', '', null, null, null, public.community_today())$$,
  '42501', null, 'la caseta no corrige el de la administración'
);
select pg_temp.login('1');
select is((select count(*)::integer from public.announcements where kind = 'lost_found'), 1, 'el vecino ve lo perdido mientras esté vigente');
select pg_temp.login('4');
select lives_ok($$select public.resolve_announcement(pg_temp.of('pase'), true)$$, 'la caseta marca que apareció');
select pg_temp.login('1');
select is_empty($$select 1 from public.announcements where kind = 'lost_found'$$, 'y el vecino ya no lo ve');

-- * El comité, solo si lo habilitan y con el módulo encendido.
select pg_temp.login('3');
select throws_ok($$select public.set_toggle_enabled('committeeAnnouncements', true)$$, '42501', null, 'el comité no se da el permiso');
select pg_temp.login('5');
select lives_ok($$select public.set_toggle_enabled('committeeAnnouncements', true)$$, 'se lo da la administración');
select pg_temp.login('3');
select lives_ok($$select pg_temp.make('asamblea', 'notice')$$, 'y entonces publica');
select pg_temp.login('5');
select public.set_toggle_enabled('announcements', false);
select pg_temp.login('3');
select throws_ok($$select pg_temp.make('y', 'notice')$$, '42501', null, 'con el módulo apagado, nadie publica');
select pg_temp.login('5');
select public.set_toggle_enabled('announcements', true);

-- * Borrar.
select pg_temp.login('1');
delete from public.announcements;
select pg_temp.login('4');
delete from public.announcements where id = pg_temp.of('luz');
reset role;
select results_eq(
  $$select count(*)::integer from public.announcements where community_id = 'test-condo' and published_at is not null$$,
  $$values (2)$$, 'lo borra su autor, nunca un vecino'
);
select is_empty($$select 1 from public.notifications where kind = 'announcement-alert'$$, 'y se van sus notificaciones');

-- * Plazo: vencidos hace más de un año y borradores de más de un día.
update public.announcements set visible_until = current_date - 400 where title = 'Medición de la luz';
-- * El trigger de auditoría no deja cambiar created_at.
alter table public.announcements disable trigger announcements_audit_fields;
update public.announcements set created_at = now() - interval '2 days' where title = 'asamblea';
select is(public.purge_old_announcements(), 2, 'borra los que cumplieron su plazo y los borradores a medias');

select * from finish();
rollback;
