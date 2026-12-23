-- * Carga de prueba: 3 meses de uso de un condominio de 88 casas, para medir la app con un volumen real.
-- ! Solo para Supabase local (o un staging vacío). Se niega a correr si encuentra una persona con un correo que no
-- ! termine en .invalid: así nunca toca la base de una comunidad real. Cambia 'no' por 'si' para ejecutarlo.
-- * Parte del seed (supabase db reset): completa hasta 88 casas y agrega todo lo que la comunidad haría en 3 meses.
-- * Las fotos quedan registradas con su ruta; `fotos.mjs` sube los archivos de muestra.

select set_config('carga.confirmar', 'no', false);
-- * Días de uso que simula: 90 por defecto; 365 para un año, con los indicadores llenos.
select set_config('carga.dias', '90', false);

-- * RUT con su dígito verificador ("12345678-5") y patente chilena sin guion ("BBCC12"), solo para esta conexión.
create function pg_temp.rut(p_number bigint) returns text language sql immutable as $$
  select p_number || '-' || case 11 - (sum(substr(reverse(p_number::text), k, 1)::int * (2 + (k - 1) % 6)) % 11)
    when 11 then '0' when 10 then 'K'
    else (11 - (sum(substr(reverse(p_number::text), k, 1)::int * (2 + (k - 1) % 6)) % 11))::text end
  from generate_series(1, length(p_number::text)) k;
$$;
create function pg_temp.plate(p_seed bigint) returns text language sql immutable as $$
  select string_agg(substr('BCDFGHJKLPRSTVWXYZ', (1 + (p_seed / power(18, k)::bigint) % 18)::int, 1), '' order by k)
    || lpad((p_seed % 100)::text, 2, '0')
  from generate_series(0, 3) k;
$$;

do $$
declare
  v_community text := (select id from public.communities limit 1);
  v_units int := 88;
  v_days int := current_setting('carga.dias')::int;
  v_now timestamptz := now();
  v_start timestamptz := date_trunc('day', now()) - make_interval(days => current_setting('carga.dias')::int);
  -- * Lo que crece con el tiempo: solicitudes y avisos al mismo ritmo que en 3 meses.
  v_requests int := current_setting('carga.dias')::int * 70 / 90;
  v_notices int := current_setting('carga.dias')::int * 80 / 90;
  v_concierge uuid := (select id from public.people where role = 'concierge' and active order by full_name limit 1);
  v_admin uuid := (select id from public.people where role = 'admin' and active limit 1);
  v_version text := (select max(version) from public.privacy_notice_reads);
  v_first text[] := array['Ana','Pedro','Camila','Diego','Valentina','Matías','Josefa','Tomás','Isidora','Benjamín',
    'Fernanda','Joaquín','Antonia','Vicente','Catalina','Martín','Sofía','Agustín','Javiera','Felipe','Trinidad',
    'Ignacio','Florencia','Sebastián','Daniela','Cristóbal','Constanza','Nicolás','Paula','Rodrigo'];
  v_last text[] := array['González','Muñoz','Rojas','Díaz','Pérez','Soto','Contreras','Silva','Martínez','Sepúlveda',
    'Morales','Rodríguez','López','Fuentes','Hernández','Torres','Araya','Flores','Espinoza','Valenzuela','Castillo',
    'Tapia','Reyes','Gutiérrez','Castro','Pizarro','Álvarez','Vásquez','Sánchez','Fernández'];
  v_couriers text[] := array['mercado-libre','falabella','paris','ripley','chilexpress','blue-express','starken',
    'correos-chile'];
  v_categories text[] := array['common-areas','lighting','gates','gardens','water','other'];
  v_spots text[];
  v_unit record;
  v_person uuid;
  v_id uuid;
  v_day date;
  v_at timestamptz;
  v_n int := 0;
  i int;
  j int;
begin
  if current_setting('carga.confirmar') <> 'si' then
    raise exception 'Cambia ''no'' por ''si'' en la primera línea para cargar los datos de prueba.';
  end if;
  if exists (select 1 from public.people where email is not null and email::text not like '%.invalid') then
    raise exception 'Esta base tiene correos reales: la carga de prueba solo corre en una base con datos ficticios.';
  end if;
  if exists (select 1 from public.units where code like 'casa-%' and code::text = 'casa-' || v_units) then
    raise exception 'La carga de prueba ya está: parte de cero con supabase db reset.';
  end if;
  perform setseed(0.42);
  v_spots := array(select id from public.parking_spots where active order by sort_order);

  -- * Viviendas hasta 88, con su casa exterior de vez en cuando.
  insert into public.units (community_id, code, label, exterior)
  select v_community, 'casa-' || n, 'Casa ' || n, n % 9 = 0
  from generate_series(1, v_units) n
  where not exists (select 1 from public.units u where u.code = 'casa-' || n);

  -- * 2 o 3 personas por casa: a cada una le falta lo que el seed no trae (propietario, cónyuge, residente o arriendo).
  for v_unit in select u.id, u.label, row_number() over (order by u.label) as n from public.units u loop
    for j in 1..(case when v_unit.n % 3 = 0 then 3 else 2 end) loop
      if (select count(*) from public.unit_members m where m.unit_id = v_unit.id) >= j then
        continue;
      end if;
      v_n := v_n + 1;
      insert into public.people (community_id, full_name, rut, email, phone, role)
      values (
        v_community,
        v_first[1 + floor(random() * 30)::int] || ' ' || v_last[1 + floor(random() * 30)::int] || ' '
          || v_last[1 + floor(random() * 30)::int],
        pg_temp.rut(10000000 + v_n * 7919),
        'carga' || v_n || '@demo.invalid',
        '9' || lpad((10000000 + v_n * 37)::text, 8, '0'),
        'resident'
      )
      returning id into v_person;
      insert into public.unit_members (community_id, unit_id, person_id, relation)
      values (
        v_community, v_unit.id, v_person,
        (case when j = 1 then (case when v_unit.n % 7 = 0 then 'tenant' else 'owner' end)
              when j = 2 then 'owner_spouse' else 'other' end)::public.unit_relation
      );
    end loop;
  end loop;

  -- * Todas las personas ya leyeron el aviso vigente (si no, la app las lleva a leerlo).
  insert into public.privacy_notice_reads (person_id, community_id, version, read_at)
  select p.id, v_community, v_version, v_start from public.people p
  on conflict do nothing;

  -- * Patentes: una por casa y una segunda en algunas.
  insert into public.vehicles (community_id, unit_id, plate)
  select v_community, u.id, pg_temp.plate(n * 31 + k)
  from (select id, row_number() over (order by label) as n from public.units) u, generate_series(1, 2) k
  where k = 1 or u.n % 3 = 0
  on conflict do nothing;

  -- * Conserjes de la caseta y sus turnos de 12 horas.
  insert into public.concierges (community_id, rut, first_name, last_name, status)
  select v_community, pg_temp.rut(15000000 + n * 104729), v_first[n * 3], v_last[n * 2], 'approved'
  from generate_series(1, 6) n
  on conflict do nothing;
  insert into public.concierge_shifts (community_id, concierge_id, person_id, started_at, ends_at, ended_at)
  select v_community, c.id, v_concierge, s, s + interval '12 hours', s + interval '12 hours'
  from generate_series(v_start + interval '8 hours', v_now - interval '12 hours', interval '12 hours') s
  cross join lateral (
    select id from public.concierges order by id offset (extract(epoch from s)::bigint / 43200) % 6 limit 1
  ) c;

  -- * Reservas de estacionamientos: cerca de la mitad de los estacionamientos cada día, sin cruzarse.
  for i in 0..(v_days + 3) loop
    v_day := (v_start + make_interval(days => i))::date;
    for j in 1..array_length(v_spots, 1) loop
      continue when random() > 0.45;
      v_at := v_day + make_interval(hours => 8 + floor(random() * 11)::int);
      select u.id, (select m.person_id from public.unit_members m where m.unit_id = u.id limit 1)
      into v_unit
      from public.units u order by random() limit 1;
      insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at,
        cancelled_at)
      values (v_community, v_unit.id, v_unit.person_id, v_spots[j], v_at,
        v_at + make_interval(hours => 1 + floor(random() * 4)::int),
        case when random() < 0.08 then v_at - interval '2 hours' end);
    end loop;
  end loop;

  -- * Visitas: unas 35 al día, la mayoría ya salieron; las de hoy, algunas siguen dentro.
  insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, plate, parking,
    spot_id, entered_at, exited_at, unidentified, description, entry_concierge_id)
  select v_community, u.id, k.kind,
    case when k.unidentified then null else v_first[1 + (g % 30)] end,
    case when k.unidentified then null else v_last[1 + ((g * 7) % 30)] end,
    case when k.unidentified then null else pg_temp.rut(5000000 + g * 613) end,
    case when k.car or k.unidentified then pg_temp.plate(g * 13) end,
    case when k.spot then 'visitor_spot' when k.car or k.unidentified then 'street' else 'none' end
      ::public.visitor_parking,
    case when k.spot then v_spots[1 + (g % array_length(v_spots, 1))] end,
    t.entered,
    case when t.entered < v_now - interval '6 hours' or g % 4 <> 0 then
      least(t.entered + make_interval(mins => 20 + (g % 240)), v_now) end,
    k.unidentified,
    case when k.unidentified then 'Repartidor en moto' end,
    (select id from public.concierges order by id offset g % 6 limit 1)
  from generate_series(1, v_days * 35) g
  cross join lateral (select v_start + make_interval(secs => random() * extract(epoch from v_now - v_start))
    as entered) t
  cross join lateral (select id from public.units order by random() limit 1) u
  cross join lateral (
    select (array['visit','visit','visit','delivery','delivery','contractor','ride'])[1 + g % 7]::public.visitor_kind
      as kind,
      g % 7 in (3, 4) and g % 3 = 0 as unidentified,
      g % 5 = 0 as car,
      g % 5 = 0 and g % 2 = 0 as spot
  ) k;

  -- * Visitas frecuentes: unas 2 por casa, casi todas aprobadas.
  insert into public.frequent_visitors (community_id, unit_id, first_name, last_name, rut, relation, status,
    requested_by)
  select v_community, u.id, v_first[1 + ((u.n * k) % 30)], v_last[1 + ((u.n + k) % 30)],
    pg_temp.rut(7000000 + u.n * 100 + k),
    (array['family','household_worker','friend','other'])[1 + (u.n + k) % 4]::public.frequent_visitor_relation,
    (case when (u.n + k) % 11 = 0 then 'pending' else 'approved' end)::public.frequent_visitor_status,
    (select person_id from public.unit_members m where m.unit_id = u.id limit 1)
  from (select id, row_number() over (order by label) as n from public.units) u, generate_series(1, 2) k;

  -- * Encomiendas: unas 22 al día; las de más de 3 días ya se entregaron, salvo algunas cerradas.
  insert into public.parcels (id, community_id, unit_id, recipient_id, recipient_name, packages, courier,
    description, status, received_at, delivered_at, delivered_to_id, delivered_to_name, closed_at, close_reason,
    photo_path, photo_thumb_path, photo_width, photo_height, letter, important)
  select x.id, v_community, x.unit_id, x.person_id, x.full_name, 1 + (g % 3),
    v_couriers[1 + g % array_length(v_couriers, 1)], 'Caja mediana', x.status, x.received,
    case when x.status = 'delivered' then x.received + make_interval(hours => 2 + g % 70) end,
    case when x.status = 'delivered' then x.person_id end,
    case when x.status = 'delivered' then x.full_name end,
    case when x.status = 'closed' then x.received + interval '6 days' end,
    case when x.status = 'closed' then 'unclaimed' end,
    case when g % 5 < 2 then v_community || '/' || x.id || '/foto.webp' end,
    case when g % 5 < 2 then v_community || '/' || x.id || '/foto.thumb.webp' end,
    case when g % 5 < 2 then 960 end, case when g % 5 < 2 then 720 end,
    g % 40 = 0, g % 40 = 0
  from generate_series(1, v_days * 22) g
  cross join lateral (
    select gen_random_uuid() as id, m.unit_id, p.id as person_id, p.full_name, r.received,
      case when r.received > v_now - interval '3 days' then 'pending'
           when g % 50 = 0 then 'closed' else 'delivered' end as status
    from (select v_start + make_interval(secs => random() * extract(epoch from v_now - v_start)) as received) r,
      public.unit_members m join public.people p on p.id = m.person_id
    order by random() limit 1
  ) x;

  -- ! Estos triggers toman el autor de la sesión, que aquí no hay: el script lo completa. Se apagan solo durante la
  -- ! carga y, si algo falla, el bloque se deshace entero y quedan encendidos.
  alter table public.wall_posts disable trigger wall_posts_author;
  alter table public.wall_comments disable trigger wall_comments_author;
  alter table public.maintenance_requests disable trigger maintenance_requests_author;
  alter table public.maintenance_updates disable trigger maintenance_updates_author;
  alter table public.maintenance_comments disable trigger maintenance_comments_author;
  -- ! Este pondría la fecha de hoy a cada solicitud: se conserva la de su reporte.
  alter table public.maintenance_requests disable trigger maintenance_requests_audit_fields;

  -- * El aviso de cada encomienda en la campana, como lo crea register_parcel(): leído si ya se retiró.
  insert into public.notifications (community_id, person_id, kind, data, created_at, read_at)
  select p.community_id, p.recipient_id, 'parcel-arrived', public.parcel_notice(p), p.received_at, p.delivered_at
  from public.parcels p
  where p.recipient_id is not null;

  -- * Muro: una publicación cada 3 días, con fotos, me gusta y comentarios.
  for i in 1..(v_days / 3) loop
    v_at := v_start + make_interval(days => i * 3, hours => 10);
    insert into public.wall_posts (community_id, author_id, author_name, author_role, title, body, published_at)
    values (v_community, v_admin, 'Administración', 'admin', 'Publicación de prueba ' || i,
      repeat('Texto de la publicación para medir la grilla del muro. ', 6), v_at)
    returning id into v_id;
    for j in 0..(i % 4) - 1 loop
      insert into public.wall_photos (community_id, post_id, storage_path, thumb_path, width, height, sort_order)
      values (v_community, v_id, v_community || '/' || v_id || '/foto-' || j || '.webp',
        v_community || '/' || v_id || '/foto-' || j || '.thumb.webp', 1280, 960, j);
    end loop;
    insert into public.wall_likes (community_id, post_id, person_id)
    select v_community, v_id, p.id from public.people p where random() < 0.25;
    insert into public.wall_comments (community_id, post_id, author_id, author_name, author_role, body)
    select v_community, v_id, p.id, p.full_name, p.role, 'Comentario de prueba ' || k
    from generate_series(1, 1 + i % 8) k
    cross join lateral (select id, full_name, role from public.people where role = 'resident' order by random()
      limit 1) p;
  end loop;

  -- * Solicitudes de mantención: unas 70 cada 3 meses, en todos los estados, con su historial, preguntas y apoyos.
  for i in 1..v_requests loop
    select m.unit_id, m.person_id into v_unit from public.unit_members m order by random() limit 1;
    insert into public.maintenance_requests (community_id, title, description, category, priority, scope, unit_id,
      reporter_id, status, started_at, resolved_at, created_at)
    values (v_community, 'Solicitud de prueba ' || i, repeat('Detalle de la solicitud. ', 5),
      v_categories[1 + i % 6], (case when i % 6 = 0 then 'urgent' else 'normal' end)::public.maintenance_priority,
      (case when i % 3 = 0 then 'unit' else 'common' end)::public.maintenance_scope,
      case when i % 3 = 0 then v_unit.unit_id end, v_unit.person_id,
      (case when i > v_requests - 15 then 'open' when i > v_requests - 25 then 'in_progress'
            when i % 9 = 0 then 'discarded'
            else 'resolved' end)::public.maintenance_status,
      case when i <= v_requests - 15 then v_start + make_interval(days => i * v_days / v_requests, hours => 30) end,
      case when i <= v_requests - 25 then v_start + make_interval(days => i * v_days / v_requests + 3) end,
      v_start + make_interval(days => i * v_days / v_requests))
    returning id into v_id;
    insert into public.maintenance_updates (community_id, request_id, status, note, author_id, author_name)
    select v_community, v_id, 'in_progress', 'Revisando', v_admin, 'Administración' where i <= v_requests - 15;
    insert into public.maintenance_comments (community_id, request_id, body, author_id)
    select v_community, v_id, 'Pregunta de prueba ' || k, v_unit.person_id from generate_series(1, i % 3) k;
    insert into public.maintenance_supports (community_id, request_id, person_id)
    select v_community, v_id, p.id from public.people p where i % 3 <> 0 and random() < 0.04 and p.id <> v_unit.person_id;
    if i % 2 = 0 then
      insert into public.maintenance_photos (community_id, request_id, storage_path, thumb_path, width, height,
        sort_order, kind)
      values (v_community, v_id, v_community || '/' || v_id || '/foto.webp',
        v_community || '/' || v_id || '/foto.thumb.webp', 1280, 960, 0, 'report');
    end if;
  end loop;

  -- * Los triggers del autor vuelven a encenderse.
  alter table public.wall_posts enable trigger wall_posts_author;
  alter table public.wall_comments enable trigger wall_comments_author;
  alter table public.maintenance_requests enable trigger maintenance_requests_author;
  alter table public.maintenance_updates enable trigger maintenance_updates_author;
  alter table public.maintenance_comments enable trigger maintenance_comments_author;
  alter table public.maintenance_requests enable trigger maintenance_requests_audit_fields;

  -- * Avisos de la caseta y la administración: unos 80 cada 3 meses, leídos por buena parte del condominio.
  for i in 1..v_notices loop
    v_at := v_start + make_interval(days => i * v_days / v_notices, hours => 9);
    insert into public.announcements (community_id, kind, title, body, visible_until, all_units, published_at,
      author_id, author_role, resolved_at)
    values (v_community, (array['works','service','lost_found','notice'])[1 + i % 4], 'Aviso de prueba ' || i,
      'Detalle del aviso de prueba.', (v_at + interval '3 days')::date, i % 10 <> 0, v_at,
      case when i % 2 = 0 then v_concierge else v_admin end,
      (case when i % 2 = 0 then 'concierge' else 'admin' end)::public.app_role,
      case when i % 4 = 2 and v_at < v_now - interval '2 days' then v_at + interval '1 day' end)
    returning id into v_id;
    if i % 10 = 0 then
      insert into public.announcement_units (announcement_id, unit_id)
      select v_id, id from public.units order by random() limit 5;
    end if;
    insert into public.announcement_reads (announcement_id, person_id, read_at)
    select v_id, p.id, v_at + make_interval(mins => floor(random() * 600)::int)
    from public.people p where p.role in ('resident', 'committee', 'events') and random() < 0.55;
    if i % 3 = 0 then
      insert into public.announcement_photos (community_id, announcement_id, storage_path, thumb_path, width,
        height, sort_order)
      values (v_community, v_id, v_community || '/' || v_id || '/foto.webp',
        v_community || '/' || v_id || '/foto.thumb.webp', 1280, 960, 0);
    end if;
  end loop;

  -- * Libro de novedades: unas 8 anotaciones al día; uno de cada diez es un reclamo.
  insert into public.logbook_entries (id, community_id, kind, occurred_at, activity, notes, unit_id, status,
    response, responded_at, author_id, author_role, concierge_id)
  select x.id, v_community, x.kind, x.at, case when x.kind = 'complaint' then 'Ruidos molestos' else 'Ronda' end,
    'Sin observaciones.',
    case when x.kind = 'complaint' then (select id from public.units order by random() limit 1) end,
    case when x.kind = 'complaint' then (case when x.at < v_now - interval '3 days' then 'closed' else 'open' end)
    end,
    case when x.kind = 'complaint' and x.at < v_now - interval '3 days' then 'Se conversó con la vivienda.' end,
    case when x.kind = 'complaint' and x.at < v_now - interval '3 days' then x.at + interval '1 day' end,
    v_concierge, 'concierge', (select id from public.concierges order by id offset g % 6 limit 1)
  from generate_series(1, v_days * 8) g
  cross join lateral (select gen_random_uuid() as id,
    (case when g % 10 = 0 then 'complaint' else 'novelty' end) as kind,
    v_start + make_interval(secs => random() * extract(epoch from v_now - v_start - interval '1 hour')) as at) x;
  insert into public.logbook_photos (community_id, entry_id, storage_path, thumb_path, width, height, sort_order)
  select v_community, e.id, v_community || '/' || e.id || '/foto.webp',
    v_community || '/' || e.id || '/foto.thumb.webp', 960, 720, 0
  from public.logbook_entries e where random() < 0.1;

  -- * Censo de mascotas: unas 70, con una o dos fotos.
  insert into public.pets (id, community_id, unit_id, name, species, sex, size, color)
  select gen_random_uuid(), v_community, u.id, 'Mascota ' || n,
    case when n % 3 = 0 then 'cat' else 'dog' end, case when n % 2 = 0 then 'female' else 'male' end,
    case when n % 3 <> 0 then (array['small','medium','large'])[1 + n % 3] end, 'Café'
  from generate_series(1, 70) n
  cross join lateral (select id from public.units order by random() limit 1) u;
  insert into public.pet_photos (community_id, pet_id, storage_path, thumb_path, width, height, sort_order)
  select v_community, p.id, v_community || '/' || p.id || '/foto-' || k || '.webp',
    v_community || '/' || p.id || '/foto-' || k || '.thumb.webp', 1280, 960, k
  from public.pets p, generate_series(0, 1) k
  where k = 0 or p.name like '%2' or p.name like '%5';

  -- * Indicadores con toda la historia, como al crearlos.
  perform public.refresh_indicators(v_community, true);
end;
$$;

-- * Lo que quedó cargado.
select 'viviendas' as tabla, count(*) from public.units
union all select 'personas', count(*) from public.people
union all select 'reservas', count(*) from public.parking_reservations
union all select 'visitas', count(*) from public.visitor_entries
union all select 'encomiendas', count(*) from public.parcels
union all select 'muro', count(*) from public.wall_posts
union all select 'solicitudes', count(*) from public.maintenance_requests
union all select 'avisos', count(*) from public.announcements
union all select 'lecturas de avisos', count(*) from public.announcement_reads
union all select 'libro de novedades', count(*) from public.logbook_entries
union all select 'mascotas', count(*) from public.pets
union all select 'notificaciones', count(*) from public.notifications
union all select 'auditoría', count(*) from public.audit_log;
