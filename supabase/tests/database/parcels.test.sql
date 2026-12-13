-- * Tests de encomiendas (pgTAP): la sorpresa (solo el destinatario la ve y recibe el aviso), titulares si el nombre
-- * no es de la casa, corregir, "No es mío", autorizado, entrega, cierre, anuncios e indicaciones, cartas certificadas, avisos y plazos.
begin;
select plan(81);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Rodrigo Demo Pérez Soto', 'enc-rodrigo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Karla Demo', 'enc-karla@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Hijo Demo', 'enc-hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Vecina Demo', 'enc-vecina@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Conserjería Demo', 'enc-conserjeria@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b6', 'test-condo', 'Comité Demo', 'enc-comite@demo.invalid', 'committee'),
  ('00000000-0000-0000-0000-0000000000b7', 'test-condo', 'Administración Demo', 'enc-admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'owner_spouse'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b3', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b4', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b6', 'other');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'enc-rodrigo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'enc-karla@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'enc-hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'enc-vecina@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'enc-conserjeria@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c6', 'enc-comite@demo.invalid');

-- * Entrar como alguien, y la última encomienda registrada (los ids los pone la base).
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000%s", "role": "authenticated"}', p_user), true);
$$;
create temp table made (label text primary key, id uuid);
grant all on made to authenticated;
create function pg_temp.parcel(p_label text) returns uuid language sql as $$
  select id from made where label = p_label;
$$;
-- * Los avisos de una persona (RLS solo deja ver los propios; el test los mira todos).
create function pg_temp.notices(p_person text, p_kind text) returns integer language sql security definer as $$
  select count(*)::int from public.notifications
  where person_id = ('00000000-0000-0000-0000-0000000000' || p_person)::uuid and kind = p_kind;
$$;

set local role authenticated;

-- * Solo el personal registra, y nadie escribe directo en la tabla.
select pg_temp.act_as('c1');
select throws_ok(
  $$select public.register_parcel('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null, 1, 'falabella', null, null, false, false)$$,
  '42501', null, 'un vecino no registra encomiendas'
);
select pg_temp.act_as('c6');
select throws_ok(
  $$select public.register_parcel('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null, 1, 'falabella', null, null, false, false)$$,
  '42501', null, 'el comité tampoco'
);

-- * Anuncios: privados de quien los hace.
select pg_temp.act_as('c1');
select lives_ok(
  $$insert into public.expected_parcels (id, community_id, unit_id, person_id, courier, expected_on)
    values ('00000000-0000-0000-0000-0000000000e1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'falabella', current_date)$$,
  'un vecino anuncia una encomienda'
);
select throws_ok(
  $$insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'falabella', current_date)$$,
  '42501', null, 'no en otra casa'
);
select throws_ok(
  $$insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'falabella', current_date)$$,
  '42501', null, 'ni a nombre de otra persona'
);
select pg_temp.act_as('c2');
select is((select count(*) from public.expected_parcels)::int, 0, 'su cónyuge no ve el anuncio');

-- * La caseta lo ve, registra la encomienda y el anuncio se cumple.
select pg_temp.act_as('c5');
select is((select count(*) from public.expected_parcels)::int, 1, 'la caseta ve el anuncio');
select lives_ok(
  $$insert into made select 'regalo', public.register_parcel('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null, 2, 'falabella', null, 'Caja grande', true, false, '00000000-0000-0000-0000-0000000000e1')$$,
  'la caseta registra una encomienda'
);
select is((select count(*) from public.expected_parcels)::int, 0, 'el anuncio cumplido se borra');
select is(
  (select recipient_name from public.parcels where id = pg_temp.parcel('regalo')), 'Rodrigo Demo Pérez Soto',
  'el nombre lo copia la base'
);
select throws_ok(
  $$select public.register_parcel('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', null, 1, 'falabella', null, null, false, false)$$,
  '42501', null, 'el destinatario debe vivir en esa casa'
);
select throws_ok(
  $$insert into public.parcels (community_id, unit_id, recipient_name, for_holders, courier)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'X', true, 'falabella')$$,
  '42501', null, 'ni la caseta escribe directo en la tabla'
);

-- * La sorpresa: solo el destinatario la ve y recibe el aviso.
select is(pg_temp.notices('b1', 'parcel-arrived'), 1, 'al destinatario le llega el aviso');
select is(pg_temp.notices('b2', 'parcel-arrived'), 0, 'a su cónyuge no');
select pg_temp.act_as('c2');
select is((select count(*) from public.parcels)::int, 0, 'su cónyuge no ve la encomienda');
select pg_temp.act_as('c6');
select is((select count(*) from public.parcels)::int, 0, 'el comité no la ve');
select pg_temp.act_as('c1');
select is((select count(*) from public.parcels)::int, 1, 'el destinatario sí');

-- * Autorizar a alguien de fuera: solo el destinatario.
select lives_ok(
  $$select public.authorize_parcel(pg_temp.parcel('regalo'), 'Juan Soto', '12345678-5', null)$$,
  'el destinatario autoriza a otra persona'
);
select throws_ok(
  $$select public.authorize_parcel(pg_temp.parcel('regalo'), 'Juan Soto', null, null)$$,
  '23514', null, 'con su documento, siempre'
);
select pg_temp.act_as('c2');
select throws_ok(
  $$select public.authorize_parcel(pg_temp.parcel('regalo'), 'Otra Persona', '12345678-5', null)$$,
  '42501', null, 'nadie más de la casa autoriza'
);
select throws_ok(
  $$select public.reject_parcel(pg_temp.parcel('regalo'))$$,
  '42501', null, 'ni dice que no es suya'
);

-- * "No es mío": la caseta la revisa antes de entregarla.
select pg_temp.act_as('c1');
select lives_ok($$select public.reject_parcel(pg_temp.parcel('regalo'))$$, 'el destinatario dice que no es suya');
select is(pg_temp.notices('b5', 'parcel-not-mine'), 1, 'la caseta recibe el aviso');
select throws_ok(
  $$select public.deliver_parcel(pg_temp.parcel('regalo'), '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'un vecino no registra entregas'
);
select pg_temp.act_as('c5');
select throws_ok(
  $$select public.deliver_parcel(pg_temp.parcel('regalo'), '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'no se entrega sin revisar el destinatario'
);
select lives_ok(
  $$select public.correct_parcel(pg_temp.parcel('regalo'), '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b4', null)$$,
  'la caseta corrige la casa y el destinatario'
);
select is(pg_temp.notices('b4', 'parcel-arrived'), 1, 'al correcto le llega su aviso');
select pg_temp.act_as('c1');
select is((select count(*) from public.parcels)::int, 0, 'quien no era ya no la ve');
select is(
  (select data ->> 'resolved' from public.notifications where kind = 'parcel-arrived'), 'not-yours',
  'y su aviso dice que no era para él'
);
select pg_temp.act_as('c4');
select is(
  (select authorized_name from public.parcels), null, 'la autorización del anterior se borra'
);

-- * Entrega: cualquiera de la casa la retira y al destinatario se le avisa quién fue.
select pg_temp.act_as('c5');
select throws_ok(
  $$select public.deliver_parcel(pg_temp.parcel('regalo'), '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'no la retira alguien de otra casa'
);
select throws_ok(
  $$select public.deliver_parcel(pg_temp.parcel('regalo'))$$,
  '42501', null, 'ni alguien de fuera sin autorización'
);
select lives_ok(
  $$select public.deliver_parcel(pg_temp.parcel('regalo'), '00000000-0000-0000-0000-0000000000b6')$$,
  'la retira otra persona de la casa'
);
select is(pg_temp.notices('b4', 'parcel-picked-up'), 1, 'a la destinataria se le avisa quién la retiró');
select throws_ok(
  $$select public.correct_parcel(pg_temp.parcel('regalo'), '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null)$$,
  '42501', null, 'entregada, ya no se corrige'
);
select lives_ok(
  $$select public.note_parcel_delivery(pg_temp.parcel('regalo'), 'Se entregó por error y se recuperó')$$,
  'pero lleva una nota'
);

-- * Un nombre que no es de la casa: la ven y reciben el aviso sus titulares, no el hijo.
select lives_ok(
  $$insert into made select 'visita', public.register_parcel('00000000-0000-0000-0000-0000000000a1', null, 'Tía Visita', 1, 'other', 'Courier Demo', null, false, true)$$,
  'registra una a nombre de alguien que no vive ahí'
);
select is(pg_temp.notices('b2', 'parcel-arrived'), 1, 'avisa a la cónyuge');
select is(pg_temp.notices('b3', 'parcel-arrived'), 0, 'no al hijo');
select pg_temp.act_as('c3');
select is((select count(*) from public.parcels)::int, 0, 'que tampoco la ve');
select pg_temp.act_as('c2');
select is((select count(*) from public.parcels)::int, 1, 'la cónyuge la ve');
select lives_ok(
  $$select public.authorize_parcel(pg_temp.parcel('visita'), 'Tía Visita', null, 'AAB123456')$$,
  'y autoriza a retirarla'
);
select pg_temp.act_as('c5');
select lives_ok($$select public.deliver_parcel(pg_temp.parcel('visita'))$$, 'la retira la persona autorizada');
select is(
  (select delivered_to_name from public.parcels where id = pg_temp.parcel('visita')), 'Tía Visita', 'queda su nombre'
);

-- * Cerrar sin entregar, con su motivo.
select lives_ok(
  $$insert into made select 'vieja', public.register_parcel('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', null, 1, 'falabella', null, null, false, false)$$,
  'registra otra'
);
select throws_ok(
  $$select public.close_parcel(pg_temp.parcel('vieja'), 'perdida')$$, '42501', null, 'el motivo es de la lista'
);
select throws_ok(
  $$select public.close_parcel(pg_temp.parcel('vieja'), 'returned')$$, '42501', null, 'la caseta no hace devoluciones'
);
select throws_ok(
  $$select public.close_parcel(pg_temp.parcel('vieja'), 'other', ' ')$$, '42501', null, 'otro motivo se explica'
);

-- * Recordatorio: cada día mientras no la retiren. Lo corre el sistema.
reset role;
select set_config('request.jwt.claims', '', true);
update public.parcels set received_at = now() - interval '1 day' where id = pg_temp.parcel('vieja');
-- * Las del seed no cuentan: solo las de este test.
update public.parcels set reminded_at = now() where community_id <> 'test-condo';
select is(public.remind_parcels(), 1, 'recuerda la que llegó ayer, no las de hoy');
select is(public.remind_parcels(), 0, 'una sola vez al día');
update public.parcels set reminded_at = now() - interval '1 day' where id = pg_temp.parcel('vieja');
select is(public.remind_parcels(), 1, 'al día siguiente la recuerda de nuevo');
select is(pg_temp.notices('b2', 'parcel-reminder'), 1, 'solo a su destinataria, y reemplaza al recordatorio anterior');
update public.community_settings set parcel_reminder_days = 3 where community_id = 'test-condo';
update public.parcels set reminded_at = now() - interval '1 day' where id = pg_temp.parcel('vieja');
select is(public.remind_parcels(), 0, 'respeta cada cuántos días eligió la administración');

set local role authenticated;
select pg_temp.act_as('c5');
select lives_ok(
  $$select public.close_parcel(pg_temp.parcel('vieja'), 'other', 'Llegó dañada.')$$,
  'la caseta la cierra sin entregar'
);
select is(pg_temp.notices('b2', 'parcel-closed'), 1, 'y se avisa a la destinataria');
select is(pg_temp.notices('b2', 'parcel-reminder'), 0, 'cerrada, el recordatorio desaparece');

-- * Indicaciones del vecino: las ve la caseta, no el resto de su casa.
select pg_temp.act_as('c1');
select throws_ok(
  $$insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on, letter, instruction)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'correo', current_date, true, 'reject')$$,
  '23514', null, 'una carta certificada no se rechaza'
);
select lives_ok(
  $$insert into public.expected_parcels (id, community_id, unit_id, person_id, courier, expected_on, letter, instruction, note) values
    ('00000000-0000-0000-0000-0000000000e2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'falabella', current_date, false, 'reject', 'Pedido 1234'),
    ('00000000-0000-0000-0000-0000000000e3', 'test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'falabella', current_date, false, 'important', null)$$,
  'pide no recibir una y marca otra como importante'
);
select throws_ok(
  $$select public.refuse_expected_parcel('00000000-0000-0000-0000-0000000000e2')$$,
  '42501', null, 'un vecino no registra rechazos'
);
select pg_temp.act_as('c5');
select throws_ok(
  $$select public.refuse_expected_parcel('00000000-0000-0000-0000-0000000000e3')$$,
  'P0002', null, 'no se rechaza una que el vecino quiere recibir'
);
select lives_ok(
  $$insert into made select 'otra', public.register_parcel('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null, 1, 'falabella', null, null, false, false, '00000000-0000-0000-0000-0000000000e2')$$,
  'recibir otra de la misma empresa'
);
select is(
  (select count(*) from public.expected_parcels where instruction = 'reject')::int, 1, 'no borra el pedido de rechazo'
);
select lives_ok(
  $$select public.refuse_expected_parcel('00000000-0000-0000-0000-0000000000e2')$$, 'la caseta registra que no la recibió'
);
select is(pg_temp.notices('b1', 'parcel-refused'), 1, 'quien lo pidió recibe el aviso');
select is(
  (select status || ' ' || description from public.parcels where close_reason = 'refused'), 'closed Pedido 1234',
  'queda en el historial'
);
select throws_ok(
  $$select public.refuse_expected_parcel('00000000-0000-0000-0000-0000000000e2')$$, 'P0002', null, 'una sola vez'
);
select lives_ok(
  $$insert into made select 'importante', public.register_parcel('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', null, 1, 'falabella', null, null, false, false, '00000000-0000-0000-0000-0000000000e3')$$,
  'registra la importante'
);
select ok((select important from public.parcels where id = pg_temp.parcel('importante')), 'y conserva la marca');

-- * Carta certificada: importante aunque nadie la haya anunciado.
select lives_ok(
  $$insert into made select 'carta', public.register_parcel('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b4', null, 1, 'correo', null, null, false, false, null, true)$$,
  'registra una carta certificada'
);
select ok((select important from public.parcels where id = pg_temp.parcel('carta')), 'siempre es importante');

-- * Se recuerda cada día aunque la administración haya elegido más, y a los días configurados se le avisa a ella.
reset role;
select set_config('request.jwt.claims', '', true);
update public.parcels set admin_alerted_at = now() where community_id <> 'test-condo';
update public.parcels set received_at = now() - interval '1 day' where id = pg_temp.parcel('carta');
select is(public.remind_parcels(), 1, 'la carta se recuerda al día siguiente');
update public.parcels set received_at = now() - interval '4 days' where id = pg_temp.parcel('carta');
select is(public.alert_unclaimed_parcels(), 0, 'antes de los 5 días no avisa a la administración');
update public.parcels set received_at = now() - interval '5 days' where id = pg_temp.parcel('carta');
select is(public.alert_unclaimed_parcels(), 1, 'a los 5 días, sí');
select is(public.alert_unclaimed_parcels(), 0, 'una sola vez por encomienda');
select is(pg_temp.notices('b7', 'parcel-unclaimed'), 1, 'lo recibe la administración');
select is(pg_temp.notices('b5', 'parcel-unclaimed'), 0, 'no la caseta');
set local role authenticated;
select pg_temp.act_as('c5');
select lives_ok(
  $$select public.deliver_parcel(pg_temp.parcel('carta'), '00000000-0000-0000-0000-0000000000b4')$$, 'al entregarla'
);

select is(pg_temp.notices('b7', 'parcel-unclaimed'), 0, 'el aviso a la administración desaparece');

-- * Plazo: se borran las entregadas o cerradas, nunca las que siguen por entregar.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.parcels (community_id, unit_id, recipient_name, for_holders, courier, received_at)
  values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'Olvidada', true, 'falabella', now() - interval '2 years');
update public.parcels set delivered_at = now() - interval '5 months' where id = pg_temp.parcel('regalo');
select is(public.purge_old_parcels(), 0, 'dentro de los 6 meses se conserva');
update public.parcels set delivered_at = now() - interval '7 months' where id = pg_temp.parcel('regalo');
select is(public.purge_old_parcels(), 1, 'borra la entregada hace más del plazo');
select is(
  (select count(*) from public.parcels where community_id = 'test-condo' and status = 'pending')::int, 3,
  'conserva las que siguen por entregar'
);

select * from finish();
rollback;
