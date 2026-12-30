-- * Tests de los avisos a la casa de una mascota (pgTAP): quién avisa, a quién le llega, que nadie sepa quién avisó,
-- * las respuestas de la casa, el historial de la administración y la limpieza.
begin;
select plan(34);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-condo', 'casa-2', 'Casa 2');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Dueña Demo Pérez', 'pn-duena@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Hijo Demo', 'pn-hijo@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b3', 'test-condo', 'Vecino Demo', 'pn-vecino@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b4', 'test-condo', 'Conserjería Demo', 'pn-conserjeria@demo.invalid', 'concierge'),
  ('00000000-0000-0000-0000-0000000000b5', 'test-condo', 'Administración Demo', 'pn-admin@demo.invalid', 'admin');
insert into public.unit_members (community_id, unit_id, person_id, relation) values
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'other'),
  ('test-condo', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3', 'owner');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'pn-duena@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'pn-hijo@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'pn-vecino@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c4', 'pn-conserjeria@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c5', 'pn-admin@demo.invalid');
insert into public.pets (id, community_id, unit_id, name, species) values
  ('00000000-0000-0000-0000-0000000000d1', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Luna', 'dog'),
  ('00000000-0000-0000-0000-0000000000d2', 'test-condo', '00000000-0000-0000-0000-0000000000a1', 'Michi', 'cat');
-- * La dueña silenció las mascotas perdidas: los avisos de la suya le llegan igual.
insert into public.notification_settings (community_id, person_id, pets) values ('test-condo', '00000000-0000-0000-0000-0000000000b1', false);

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-0000-0000-0000000000%s", "role": "authenticated"}', p_user), true);
$$;
-- * El id del aviso abierto, sin RLS (para probar que otro no lo puede usar).
create function pg_temp.open_notice(p_pet text) returns uuid language sql security definer as $$
  select id from public.pet_notices
  where pet_id = ('00000000-0000-0000-0000-0000000000' || p_pet)::uuid and closed_at is null;
$$;

set local role authenticated;

-- * Un vecino no avisa ni escribe directo.
select pg_temp.act_as('c3');
select throws_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d1', 'loose')$$, '42501', null, 'un vecino no avisa a otra casa');
select throws_ok(
  $$insert into public.pet_notices (community_id, pet_id, reason) values ('test-condo', '00000000-0000-0000-0000-0000000000d1', 'loose')$$,
  '42501', null, 'ni escribe directo'
);

-- * La conserjería avisa.
select pg_temp.act_as('c4');
select throws_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d2', 'leash')$$, '22023', null, 'la correa es solo de los perros');
select throws_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d2', 'other', '  ')$$, '22023', null, '"Otro" pide decir qué pasó');
select throws_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d2', 'inventado')$$, '23514', null, 'un motivo que no existe se rechaza');
select lives_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d1', 'loose', ' Está en la plaza ')$$, 'conserjería avisa a la casa');
select is((select note from public.pet_notices), 'Está en la plaza', 'y ve el aviso abierto');
select throws_ok($$select created_by from public.pet_notices$$, '42501', null, 'nadie lee quién avisó');
reset role;
select results_eq(
  $$select person_id from public.notifications where kind = 'pet-notice' order by person_id$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid), ('00000000-0000-0000-0000-0000000000b2'::uuid)$$,
  'le llega solo a la casa, también a quien silenció las perdidas'
);
-- * Sin el id del aviso: es al azar y a veces contiene "b4".
select ok(
  (select bool_and((data - 'noticeId')::text not like '%b4%' and data::text not ilike '%conserjer%') from public.notifications where kind = 'pet-notice'),
  'y la notificación no dice quién avisó'
);
select ok(public.is_push_kind('pet-notice') and public.is_push_kind('pet-notice-reply'), 'llegan al celular');
set local role authenticated;

-- * El vecino de otra casa no lo ve ni lo responde.
select pg_temp.act_as('c3');
select is((select count(*) from public.pet_notices)::int, 0, 'otra casa no ve el aviso');
select throws_ok($$select public.answer_pet_notice(pg_temp.open_notice('d1'), 'resolved')$$, 'P0002', null, 'ni lo responde');
select throws_ok($$select public.close_pet_notice(pg_temp.open_notice('d1'))$$, '42501', null, 'ni lo cierra');

-- * La casa responde.
select pg_temp.act_as('c2');
select is((select count(*) from public.pet_notices)::int, 1, 'la casa ve el aviso');
select throws_ok($$select created_by from public.pet_notices$$, '42501', null, 'pero no quién avisó');
select lives_ok($$select public.answer_pet_notice(pg_temp.open_notice('d1'), 'on-way')$$, 'cualquiera de la casa va en camino');
select is((select on_way_name from public.pet_notices), 'Hijo Demo', 'queda quién va');
select pg_temp.act_as('c1');
select lives_ok($$select public.answer_pet_notice(pg_temp.open_notice('d1'), 'resolved')$$, 'la dueña lo cierra');
select is((select count(*) from public.pet_notices)::int, 0, 'cerrado, la casa ya no lo ve');
reset role;
select results_eq(
  $$select person_id, data ->> 'answer' from public.notifications where kind = 'pet-notice-reply' order by 2$$,
  $$values
    ('00000000-0000-0000-0000-0000000000b4'::uuid, 'on-way'),
    ('00000000-0000-0000-0000-0000000000b4'::uuid, 'resolved')$$,
  'las respuestas llegan a quien avisó'
);
select ok((select bool_and((data ->> 'resolved')::boolean) from public.notifications where kind = 'pet-notice'), 'el aviso de la campana queda cerrado');
set local role authenticated;

-- * En la caseta: la entrega el personal. Uno nuevo reemplaza al abierto.
select pg_temp.act_as('c4');
select lives_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d1', 'loose')$$, 'otra vez suelta');
select lives_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d1', 'held')$$, 'y luego la tiene la caseta');
select is((select count(*) from public.pet_notices)::int, 1, 'queda un solo aviso abierto');
select pg_temp.act_as('c1');
select throws_ok($$select public.answer_pet_notice(pg_temp.open_notice('d1'), 'resolved')$$, '22023', null, 'la casa no cierra la que tiene la caseta');
select pg_temp.act_as('c4');
select lives_ok($$select public.close_pet_notice(pg_temp.open_notice('d1'))$$, 'la cierra la caseta al entregarla');
select is((select count(*) from public.pet_notices)::int, 0, 'la caseta no ve los anteriores');
select pg_temp.act_as('c5');
select is((select count(*) from public.pet_notices)::int, 3, 'la administración ve el historial');

-- * Reportarla perdida cierra el aviso a la casa.
select pg_temp.act_as('c4');
select lives_ok($$select public.send_pet_notice('00000000-0000-0000-0000-0000000000d2', 'loose')$$, 'avisa por la gata');
select lives_ok($$select public.report_lost_pet('00000000-0000-0000-0000-0000000000d2')$$, 'no aparece: la reporta perdida');
reset role;
select is((select outcome from public.pet_notices where pet_id = '00000000-0000-0000-0000-0000000000d2'), 'lost', 'y el aviso a la casa se cierra');

-- * Limpieza (sin el trigger que cuida la fecha de creación).
alter table public.pet_notices disable trigger pet_notices_audit_fields;
update public.pet_notices set closed_at = null, outcome = null, created_at = now() - interval '8 days'
where pet_id = '00000000-0000-0000-0000-0000000000d2';
select is(public.expire_pet_notices(), 1, 'a la semana se cierra solo');
update public.pet_notices set closed_at = now() - interval '13 months' where outcome = 'expired';
select is(public.purge_old_pet_notices(), 1, 'pasado el plazo se borra');

select * from finish();
rollback;
