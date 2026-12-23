-- ! Archivo generado por src/sites/seed.ts (npm run db:seed): no editar a mano.
-- ! Datos ficticios del modo demo para la base local y el CI. Nunca aplicarlo al proyecto remoto.

-- * Santa Herminia IV (santa-herminia-iv)
insert into public.communities (id, name, time_zone) values ('santa-herminia-iv', 'Santa Herminia IV', 'America/Santiago');
insert into public.community_settings (community_id, parking_max_hours, parking_max_active_per_unit,
  parking_booking_window_days, parking_slot_minutes) values ('santa-herminia-iv', 8, 3, 1, 60);

insert into public.units (community_id, code, label, exterior) values
  ('santa-herminia-iv', 'casa-1', 'Casa 1', false),
  ('santa-herminia-iv', 'casa-2', 'Casa 2', false),
  ('santa-herminia-iv', 'casa-3', 'Casa 3', false),
  ('santa-herminia-iv', 'casa-4', 'Casa 4', false),
  ('santa-herminia-iv', 'casa-5', 'Casa 5', false),
  ('santa-herminia-iv', 'casa-6', 'Casa 6', false),
  ('santa-herminia-iv', 'casa-7', 'Casa 7', false),
  ('santa-herminia-iv', 'casa-8', 'Casa 8', false),
  ('santa-herminia-iv', 'casa-9', 'Casa 9', false),
  ('santa-herminia-iv', 'casa-10', 'Casa 10', false),
  ('santa-herminia-iv', 'casa-11', 'Casa 11', false),
  ('santa-herminia-iv', 'casa-12', 'Casa 12', false),
  ('santa-herminia-iv', 'casa-13', 'Casa 13', false),
  ('santa-herminia-iv', 'casa-14', 'Casa 14', false),
  ('santa-herminia-iv', 'casa-15', 'Casa 15', false),
  ('santa-herminia-iv', 'casa-16', 'Casa 16', false),
  ('santa-herminia-iv', 'casa-17', 'Casa 17', false),
  ('santa-herminia-iv', 'casa-18', 'Casa 18', false),
  ('santa-herminia-iv', 'casa-19', 'Casa 19', false),
  ('santa-herminia-iv', 'casa-20', 'Casa 20', false),
  ('santa-herminia-iv', 'casa-21', 'Casa 21', false),
  ('santa-herminia-iv', 'casa-22', 'Casa 22', false),
  ('santa-herminia-iv', 'casa-23', 'Casa 23', false),
  ('santa-herminia-iv', 'casa-24', 'Casa 24', false),
  ('santa-herminia-iv', 'casa-25', 'Casa 25', false),
  ('santa-herminia-iv', 'casa-26', 'Casa 26', false),
  ('santa-herminia-iv', 'casa-27', 'Casa 27', false),
  ('santa-herminia-iv', 'casa-28', 'Casa 28', false),
  ('santa-herminia-iv', 'casa-29', 'Casa 29', false),
  ('santa-herminia-iv', 'casa-30', 'Casa 30', false),
  ('santa-herminia-iv', 'casa-31', 'Casa 31', false),
  ('santa-herminia-iv', 'casa-32', 'Casa 32', false),
  ('santa-herminia-iv', 'casa-33', 'Casa 33', false),
  ('santa-herminia-iv', 'casa-34', 'Casa 34', false),
  ('santa-herminia-iv', 'casa-35', 'Casa 35', false),
  ('santa-herminia-iv', 'casa-36', 'Casa 36', false),
  ('santa-herminia-iv', 'casa-37', 'Casa 37', false),
  ('santa-herminia-iv', 'casa-38', 'Casa 38', false),
  ('santa-herminia-iv', 'casa-39', 'Casa 39', false),
  ('santa-herminia-iv', 'casa-40', 'Casa 40', false),
  ('santa-herminia-iv', 'casa-41', 'Casa 41', true),
  ('santa-herminia-iv', 'casa-42', 'Casa 42', true),
  ('santa-herminia-iv', 'casa-43', 'Casa 43', true),
  ('santa-herminia-iv', 'casa-44', 'Casa 44', true),
  ('santa-herminia-iv', 'casa-45', 'Casa 45', true),
  ('santa-herminia-iv', 'casa-46', 'Casa 46', true),
  ('santa-herminia-iv', 'casa-47', 'Casa 47', true),
  ('santa-herminia-iv', 'casa-48', 'Casa 48', true),
  ('santa-herminia-iv', 'casa-49', 'Casa 49', true),
  ('santa-herminia-iv', 'casa-50', 'Casa 50', true);

insert into public.people (community_id, full_name, email, role, committee_responsible, committee_position) values
  ('santa-herminia-iv', 'Vecino demo 1', 'vecino1@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 2', 'vecino2@demo.invalid', 'committee', true, 'president'),
  ('santa-herminia-iv', 'Vecino demo 3', 'vecino3@demo.invalid', 'events', false, null),
  ('santa-herminia-iv', 'Vecino demo 4', 'vecino4@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 5', 'vecino5@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 6', 'vecino6@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 7', 'vecino7@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 8', 'vecino8@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 9', 'vecino9@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 10', 'vecino10@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 11', 'vecino11@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 12', 'vecino12@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 13', 'vecino13@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 14', 'vecino14@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 15', 'vecino15@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 16', 'vecino16@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 17', 'vecino17@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 18', 'vecino18@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 19', 'vecino19@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 20', 'vecino20@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 21', 'vecino21@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 22', 'vecino22@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 23', 'vecino23@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 24', 'vecino24@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 25', 'vecino25@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 26', 'vecino26@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 27', 'vecino27@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 28', 'vecino28@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 29', 'vecino29@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 30', 'vecino30@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 31', 'vecino31@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 32', 'vecino32@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 33', 'vecino33@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 34', 'vecino34@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 35', 'vecino35@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 36', 'vecino36@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 37', 'vecino37@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 38', 'vecino38@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 39', 'vecino39@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 40', 'vecino40@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 41', 'vecino41@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 42', 'vecino42@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 43', 'vecino43@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 44', 'vecino44@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 45', 'vecino45@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 46', 'vecino46@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 47', 'vecino47@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 48', 'vecino48@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 49', 'vecino49@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Vecino demo 50', 'vecino50@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Cónyuge demo 33', 'conyuge33@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Cónyuge demo 44', 'conyuge44@demo.invalid', 'resident', false, null),
  ('santa-herminia-iv', 'Conserjería demo', 'conserjeria@demo.invalid', 'concierge', false, null),
  ('santa-herminia-iv', 'Administración demo', 'administracion@demo.invalid', 'admin', false, null),
  ('santa-herminia-iv', 'Super administrador demo', 'superadmin@demo.invalid', 'superadmin', false, null);

insert into public.unit_members (community_id, unit_id, person_id, relation)
select 'santa-herminia-iv', u.id, p.id, m.relation::public.unit_relation
from (values
  ('casa-1', 'vecino1@demo.invalid', 'owner'),
  ('casa-2', 'vecino2@demo.invalid', 'owner'),
  ('casa-3', 'vecino3@demo.invalid', 'owner'),
  ('casa-4', 'vecino4@demo.invalid', 'owner'),
  ('casa-5', 'vecino5@demo.invalid', 'owner'),
  ('casa-6', 'vecino6@demo.invalid', 'owner'),
  ('casa-7', 'vecino7@demo.invalid', 'tenant'),
  ('casa-8', 'vecino8@demo.invalid', 'owner'),
  ('casa-9', 'vecino9@demo.invalid', 'owner'),
  ('casa-10', 'vecino10@demo.invalid', 'owner'),
  ('casa-11', 'vecino11@demo.invalid', 'owner'),
  ('casa-12', 'vecino12@demo.invalid', 'owner'),
  ('casa-13', 'vecino13@demo.invalid', 'owner'),
  ('casa-14', 'vecino14@demo.invalid', 'tenant'),
  ('casa-15', 'vecino15@demo.invalid', 'owner'),
  ('casa-16', 'vecino16@demo.invalid', 'owner'),
  ('casa-17', 'vecino17@demo.invalid', 'owner'),
  ('casa-18', 'vecino18@demo.invalid', 'owner'),
  ('casa-19', 'vecino19@demo.invalid', 'owner'),
  ('casa-20', 'vecino20@demo.invalid', 'owner'),
  ('casa-21', 'vecino21@demo.invalid', 'tenant'),
  ('casa-22', 'vecino22@demo.invalid', 'owner'),
  ('casa-23', 'vecino23@demo.invalid', 'owner'),
  ('casa-24', 'vecino24@demo.invalid', 'owner'),
  ('casa-25', 'vecino25@demo.invalid', 'owner'),
  ('casa-26', 'vecino26@demo.invalid', 'owner'),
  ('casa-27', 'vecino27@demo.invalid', 'owner'),
  ('casa-28', 'vecino28@demo.invalid', 'tenant'),
  ('casa-29', 'vecino29@demo.invalid', 'owner'),
  ('casa-30', 'vecino30@demo.invalid', 'owner'),
  ('casa-31', 'vecino31@demo.invalid', 'owner'),
  ('casa-32', 'vecino32@demo.invalid', 'owner'),
  ('casa-33', 'vecino33@demo.invalid', 'owner'),
  ('casa-34', 'vecino34@demo.invalid', 'owner'),
  ('casa-35', 'vecino35@demo.invalid', 'tenant'),
  ('casa-36', 'vecino36@demo.invalid', 'owner'),
  ('casa-37', 'vecino37@demo.invalid', 'owner'),
  ('casa-38', 'vecino38@demo.invalid', 'owner'),
  ('casa-39', 'vecino39@demo.invalid', 'owner'),
  ('casa-40', 'vecino40@demo.invalid', 'owner'),
  ('casa-41', 'vecino41@demo.invalid', 'owner'),
  ('casa-42', 'vecino42@demo.invalid', 'tenant'),
  ('casa-43', 'vecino43@demo.invalid', 'owner'),
  ('casa-44', 'vecino44@demo.invalid', 'owner'),
  ('casa-45', 'vecino45@demo.invalid', 'owner'),
  ('casa-46', 'vecino46@demo.invalid', 'owner'),
  ('casa-47', 'vecino47@demo.invalid', 'owner'),
  ('casa-48', 'vecino48@demo.invalid', 'owner'),
  ('casa-49', 'vecino49@demo.invalid', 'tenant'),
  ('casa-50', 'vecino50@demo.invalid', 'owner'),
  ('casa-33', 'conyuge33@demo.invalid', 'owner_spouse'),
  ('casa-44', 'conyuge44@demo.invalid', 'owner_spouse')
) as m (unit_code, email, relation)
join public.units u on u.community_id = 'santa-herminia-iv' and u.code = m.unit_code
join public.people p on p.community_id = 'santa-herminia-iv' and p.email = m.email;

-- * Las personas del demo ya leyeron el aviso de privacidad: entran directo (los E2E contra Supabase también).
insert into public.privacy_notice_reads (person_id, community_id, version)
select id, community_id, '2026-12-24' from public.people where community_id = 'santa-herminia-iv';

insert into public.vehicles (community_id, unit_id, plate)
select 'santa-herminia-iv', u.id, v.plate
from (values
  ('casa-1', 'DEMO10'),
  ('casa-2', 'DEMO11'),
  ('casa-3', 'DEMO12'),
  ('casa-4', 'DEMO13'),
  ('casa-5', 'DEMO14'),
  ('casa-6', 'DEMO15'),
  ('casa-7', 'DEMO16'),
  ('casa-8', 'DEMO17'),
  ('casa-9', 'DEMO18'),
  ('casa-10', 'DEMO19'),
  ('casa-11', 'DEMO20'),
  ('casa-12', 'DEMO21'),
  ('casa-13', 'DEMO22'),
  ('casa-14', 'DEMO23'),
  ('casa-15', 'DEMO24'),
  ('casa-16', 'DEMO25'),
  ('casa-17', 'DEMO26'),
  ('casa-18', 'DEMO27'),
  ('casa-19', 'DEMO28'),
  ('casa-20', 'DEMO29')
) as v (unit_code, plate)
join public.units u on u.community_id = 'santa-herminia-iv' and u.code = v.unit_code;

insert into public.maintenance_requests (community_id, title, description, category, priority, scope, unit_id, reporter_id, status, assignee)
select 'santa-herminia-iv', m.title, m.description, m.category, m.priority::public.maintenance_priority, m.scope::public.maintenance_scope, u.id, p.id, m.status::public.maintenance_status, m.assignee
from (values
  ('Luminaria quemada en el pasaje 3', 'Frente a la casa 12, de noche queda oscuro.', 'lighting', 'urgent', 'common', null, 'vecino5@demo.invalid', 'open', null),
  ('Basurero roto junto a la plaza', '', 'common-areas', 'normal', 'common', null, 'vecino8@demo.invalid', 'in_progress', 'Conserjería'),
  ('Humedad en el muro medianero', 'Aparece después de regar el jardín común.', 'water', 'normal', 'unit', 'casa-7', 'vecino7@demo.invalid', 'open', null),
  ('Portón de visitas no cierra', '', 'gates', 'urgent', 'common', null, 'conserjeria@demo.invalid', 'resolved', 'Portones Demo')
) as m (title, description, category, priority, scope, unit_code, email, status, assignee)
left join public.units u on u.community_id = 'santa-herminia-iv' and u.code = m.unit_code
join public.people p on p.community_id = 'santa-herminia-iv' and p.email = m.email;

insert into public.pets (community_id, unit_id, name, species, species_other, sex, size, color, breed, birth_month, national_registry, chip, lost_at, lost_note, lost_contact_name)
select 'santa-herminia-iv', u.id, m.name, m.species, m.species_other, m.sex, m.size, m.color, m.breed, m.birth_month, m.national_registry, m.chip, m.lost_at, m.lost_note, m.lost_contact_name
from (values
  ('casa-4', 'Rocco', 'dog', null, 'male', 'large', 'Negro', 'Labrador', '2021-03-01'::date, true, '900000000000001', null::timestamptz, null, null),
  ('casa-4', 'Kira', 'dog', null, 'female', 'small', 'Café con blanco', null, '2023-08-01'::date, null, null, null::timestamptz, null, null),
  ('casa-6', 'Michi', 'cat', null, 'female', null, 'Gris atigrado', null, '2020-01-01'::date, null, null, null::timestamptz, null, null),
  ('casa-6', 'Tom', 'cat', null, 'male', null, 'Naranjo', null, null::date, null, null, null::timestamptz, null, null),
  ('casa-6', 'Nieve', 'cat', null, 'female', null, 'Blanca', null, '2024-05-01'::date, null, null, null::timestamptz, null, null),
  ('casa-9', 'Canela', 'dog', null, 'female', 'medium', 'Canela, collar rojo', 'Mestiza', '2022-11-01'::date, true, '900000000000002', now(), 'Se escapó por el portón de visitas en la mañana.', 'Vecino demo 9'),
  ('casa-44', 'Bugs', 'rabbit', null, null, null, 'Blanco con orejas grises', null, null::date, null, null, null::timestamptz, null, null)
) as m (unit_code, name, species, species_other, sex, size, color, breed, birth_month, national_registry, chip, lost_at, lost_note, lost_contact_name)
join public.units u on u.community_id = 'santa-herminia-iv' and u.code = m.unit_code;

insert into public.parcels (community_id, unit_id, recipient_id, recipient_name, for_holders, packages, courier, courier_other, description, fragile, refrigerated, letter, important, received_at, status, delivered_at, delivered_to_id, delivered_to_name)
select 'santa-herminia-iv', u.id, p.id, m.recipient_name, p.id is null, m.packages, m.courier, m.courier_other, m.description, m.fragile, m.refrigerated, m.letter, m.letter, now() - make_interval(days => m.days_ago, hours => 1), case when d.id is null then 'pending' else 'delivered' end, case when d.id is not null then now() - make_interval(days => greatest(m.days_ago - 1, 0)) end, d.id, d.full_name
from (values
  ('casa-44', 'conyuge44@demo.invalid', 'Cónyuge demo 44', 2, 'falabella', null, 'Cajas medianas', true, false, false, 0, null),
  ('casa-45', 'vecino45@demo.invalid', 'Vecino demo 45', 1, 'mercado-libre', null, 'Bolsa gris', false, false, false, 6, null),
  ('casa-46', null, 'Visita demo', 1, 'other', 'Despacho demo', null, false, true, false, 0, null),
  ('casa-1', 'vecino1@demo.invalid', 'Vecino demo 1', 1, 'blue-express', null, 'Caja chica', false, false, false, 1, null),
  ('casa-1', 'vecino1@demo.invalid', 'Vecino demo 1', 1, 'starken', null, 'Sobre acolchado', false, false, false, 9, 'vecino1@demo.invalid'),
  ('casa-45', 'vecino45@demo.invalid', 'Vecino demo 45', 1, 'correos-chile', null, null, false, false, true, 0, null)
) as m (unit_code, email, recipient_name, packages, courier, courier_other, description, fragile, refrigerated, letter, days_ago, delivered_email)
join public.units u on u.community_id = 'santa-herminia-iv' and u.code = m.unit_code
left join public.people p on p.community_id = 'santa-herminia-iv' and p.email = m.email
left join public.people d on d.community_id = 'santa-herminia-iv' and d.email = m.delivered_email;

insert into public.expected_parcels (community_id, unit_id, person_id, courier, expected_on, letter, instruction, note)
select 'santa-herminia-iv', u.id, p.id, m.courier, current_date + m.days_ahead, m.letter, m.instruction, m.note
from (values
  ('casa-45', 'vecino45@demo.invalid', 'paris', 1, false, 'receive', null),
  ('casa-44', 'conyuge44@demo.invalid', 'ripley', 0, false, 'reject', 'Compra anulada, pedido 1234'),
  ('casa-1', 'vecino1@demo.invalid', 'correos-chile', 3, true, 'important', null)
) as m (unit_code, email, courier, days_ahead, letter, instruction, note)
join public.units u on u.community_id = 'santa-herminia-iv' and u.code = m.unit_code
join public.people p on p.community_id = 'santa-herminia-iv' and p.email = m.email;

insert into public.announcements (community_id, kind, title, body, event_on, from_time, to_time, visible_until, all_units, published_at, author_id, author_role)
select 'santa-herminia-iv', m.kind, m.title, m.body, t.today + m.event_in_days, m.from_time, m.to_time, t.today + m.visible_days, m.all_units, now() - make_interval(days => m.days_ago, mins => 30), a.id, a.role
from (values
  ('works', 'Vienen a medir la luz', 'El técnico pasa casa por casa. Deja libre el acceso al medidor.', 'concierge', 0, 0, '10:00'::time, '13:00'::time, 0, true),
  ('lost_found', 'Encontramos unas llaves', 'Tienen un llavero rojo. Están en la conserjería.', 'concierge', 0, null::integer, null::time, null::time, 7, true),
  ('notice', 'Asamblea de copropietarios', 'En la sala multiuso. Si no puedes asistir, envía un poder a la administración.', 'admin', 1, 5, '19:30'::time, null::time, 5, true),
  ('works', 'Trabajan en las tapas subterráneas', 'Puede haber ruido frente a tu casa.', 'concierge', 0, 1, '09:00'::time, null::time, 1, false),
  ('service', 'Corte de agua', 'La empresa de agua repara una matriz en la calle.', 'admin', 4, -4, null::time, '18:00'::time, -4, true)
) as m (kind, title, body, author_role, days_ago, event_in_days, from_time, to_time, visible_days, all_units)
cross join (select (now() at time zone 'America/Santiago')::date as today) t
cross join lateral (select id, role from public.people where community_id = 'santa-herminia-iv' and role::text = m.author_role order by email limit 1) a;

insert into public.announcement_units (announcement_id, unit_id)
select a.id, u.id
from (values
  ('Trabajan en las tapas subterráneas', 'casa-1'),
  ('Trabajan en las tapas subterráneas', 'casa-2')
) as m (title, unit_code)
join public.announcements a on a.community_id = 'santa-herminia-iv' and a.title = m.title
join public.units u on u.community_id = 'santa-herminia-iv' and u.code = m.unit_code;

insert into public.announcement_templates (community_id, kind, title, body, visible_days, push) values
  ('santa-herminia-iv', 'service', 'Sala de basura cerrada', 'Se llenó: abre mañana, cuando pase el camión. Guarda tus bolsas en casa y no las dejes en el piso.', 1, false),
  ('santa-herminia-iv', 'works', 'Fumigación de jardines', 'Mantén a tus mascotas y a los niños lejos de las áreas verdes hasta mañana.', 0, false);

-- * Libro de novedades: lo anota la cuenta de conserjería; lo respondido, la administración.
insert into public.logbook_entries (community_id, kind, occurred_at, activity, notes, unit_id, status, response, responded_at, responder_id, responder_role, author_id, author_role)
select 'santa-herminia-iv', m.kind, now() - make_interval(hours => m.hours_ago), m.activity, m.notes, u.id,
  case when m.kind = 'complaint' then case when m.closed then 'closed' else 'open' end end,
  m.response, case when m.response is not null then now() - make_interval(hours => m.hours_ago) end,
  case when m.response is not null then r.id end, case when m.response is not null then r.role end, a.id, a.role
from (values
  ('novelty', 'Recibo el turno sin novedades', '', null, 2, null, false),
  ('novelty', 'Monitoreo de CCTV sin observaciones', '', null, 1, null, false),
  ('complaint', 'Ruidos molestos', 'Vecinos de la casa del lado llaman por música fuerte después de las 23:00. Se habló por citófono.', 'casa-14', 10, null, false),
  ('novelty', 'Portón vehicular queda abierto', 'Se cierra a mano y se avisa a la administración para revisar el motor.', null, 12, null, false),
  ('complaint', 'Auto mal estacionado frente al acceso', '', 'casa-7', 30, 'Se habló con la vivienda: no volverá a pasar.', true)
) as m (kind, activity, notes, unit_code, hours_ago, response, closed)
left join public.units u on u.community_id = 'santa-herminia-iv' and u.code = m.unit_code
cross join lateral (select id, role from public.people where community_id = 'santa-herminia-iv' and role = 'concierge' order by email limit 1) a
cross join lateral (select id, role from public.people where community_id = 'santa-herminia-iv' and role = 'admin' order by email limit 1) r;

insert into public.logbook_phrases (community_id, text, notes) values
  ('santa-herminia-iv', 'Recibo el turno sin novedades', ''),
  ('santa-herminia-iv', 'Entrego el turno sin novedades', ''),
  ('santa-herminia-iv', 'Monitoreo de CCTV sin observaciones', ''),
  ('santa-herminia-iv', 'Ronda perimetral sin novedades', 'Portones cerrados, sala de basura y estacionamientos revisados.');

insert into public.parking_spots (community_id, id, label, accessible, sort_order) values
  ('santa-herminia-iv', '1', 'Estacionamiento 1', true, 0),
  ('santa-herminia-iv', '2', 'Estacionamiento 2', true, 1),
  ('santa-herminia-iv', '3', 'Estacionamiento 3', false, 2),
  ('santa-herminia-iv', '4', 'Estacionamiento 4', false, 3),
  ('santa-herminia-iv', '5', 'Estacionamiento 5', false, 4),
  ('santa-herminia-iv', '6', 'Estacionamiento 6', false, 5),
  ('santa-herminia-iv', '7', 'Estacionamiento 7', false, 6),
  ('santa-herminia-iv', '8', 'Estacionamiento 8', false, 7),
  ('santa-herminia-iv', '9', 'Estacionamiento 9', false, 8),
  ('santa-herminia-iv', '10', 'Estacionamiento 10', false, 9),
  ('santa-herminia-iv', '11', 'Estacionamiento 11', false, 10),
  ('santa-herminia-iv', '12', 'Estacionamiento 12', false, 11),
  ('santa-herminia-iv', '13', 'Estacionamiento 13', false, 12);

-- * Directorio de santa-herminia-iv
delete from public.directory_groups where community_id = 'santa-herminia-iv';
delete from public.directory_bank_accounts where community_id = 'santa-herminia-iv';
delete from public.directory_links where community_id = 'santa-herminia-iv';
delete from public.directory_notes where community_id = 'santa-herminia-iv';
do $directory$
declare
  g uuid;
begin
  insert into public.directory_groups (community_id, key, title, email, phone, sort_order)
    values ('santa-herminia-iv', 'committee', 'Comité', 'comite@demo.invalid', null, 0)
    returning id into g;
  insert into public.directory_groups (community_id, key, title, email, phone, sort_order)
    values ('santa-herminia-iv', 'stewards', 'Mayordomía', null, null, 1)
    returning id into g;
  insert into public.directory_contacts (community_id, group_id, name, role_title, unit_label, phone, email, sort_order) values
    ('santa-herminia-iv', g, 'Mayordoma demo', 'Mayordoma', null, '9 0000 0003', null, 0),
    ('santa-herminia-iv', g, 'Jardinero demo', 'Jardinero', null, '9 0000 0004', null, 1),
    ('santa-herminia-iv', g, 'Auxiliar demo', 'Auxiliar de aseo', null, '9 0000 0005', null, 2);
  insert into public.directory_groups (community_id, key, title, email, phone, sort_order)
    values ('santa-herminia-iv', 'administration', 'Administración', null, null, 2)
    returning id into g;
  insert into public.directory_contacts (community_id, group_id, name, role_title, unit_label, phone, email, sort_order) values
    ('santa-herminia-iv', g, 'Administrador demo', null, null, '9 0000 0001', 'administracion@demo.invalid', 0);
  insert into public.directory_groups (community_id, key, title, email, phone, sort_order)
    values ('santa-herminia-iv', 'concierge', 'Conserjería', null, '9 0000 0002', 3)
    returning id into g;
end;
$directory$;
insert into public.directory_bank_accounts (community_id, holder, tax_id, bank, account_type, account_number) values
  ('santa-herminia-iv', 'Condominio demo', '11.111.111-1', 'Banco demo', 'Cuenta corriente', '000-000-000');
insert into public.directory_links (community_id, label, url, description, sort_order) values
  ('santa-herminia-iv', 'Reglamento', 'https://example.com/reglamento', 'Documentos del condominio', 0);
insert into public.directory_notes (community_id, title, body, sort_order) values
  ('santa-herminia-iv', 'Certificado de residencia', 'Pídelo en la app: Solicitudes → Certificado de residencia. Es gratuito.', 0);

-- * Indicadores con los datos de arriba (en el remoto los calcula pg_cron cada hora).
select public.refresh_indicators('santa-herminia-iv', true);
