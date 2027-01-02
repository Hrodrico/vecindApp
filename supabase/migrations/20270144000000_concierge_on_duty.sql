/**
 * * "En la caseta": los vecinos ven quién está de turno (primer nombre y foto) y quiénes ingresaron hoy. Nada más: ni
 * * el apellido, ni el RUT, ni los turnos de otros días.
 * *
 * * - Depende del interruptor conciergeOnDuty (parte apagado) y del conserje de turno.
 * * - La gestión carga la foto y si es titular o reemplazo; quien se registra en la caseta queda como reemplazo.
 */

alter table public.concierges
  add column kind text not null default 'regular'
    constraint concierges_kind_check check (kind in ('regular', 'replacement')),
  -- * Una sola foto por conserje, en el bucket privado `concierges`.
  add column photo_path text
    constraint concierges_photo_path_check
    check (photo_path is null or public.storage_path_ok(photo_path, community_id, id));

-- * Quienes ya se habían registrado solos en la caseta son reemplazos (la gestión lo puede corregir).
select set_config('app.skip_audit', 'on', false);
update public.concierges c set kind = 'replacement'
from public.people p
where p.id = c.created_by and p.role = 'concierge' and c.status in ('approved', 'pending');
select set_config('app.skip_audit', 'off', false);

-- * ---------- Gestión ----------

drop function public.list_concierges();
create function public.list_concierges()
returns table (
  id uuid,
  rut text,
  first_name text,
  last_name text,
  status text,
  has_pin boolean,
  locked_until timestamptz,
  created_at timestamptz,
  has_passkey boolean,
  kind text,
  photo_path text
)
language sql stable security definer
set search_path = ''
as $$
  select c.id, c.rut, c.first_name, c.last_name, c.status, p.concierge_id is not null,
    case when p.locked_until > now() then p.locked_until end, c.created_at,
    exists (select 1 from public.concierge_passkeys k where k.concierge_id = c.id),
    c.kind, c.photo_path
  from public.concierges c
  left join public.concierge_pins p on p.concierge_id = c.id
  where c.community_id = public.current_community_id() and public.can_manage_concierges()
  order by c.first_name, c.last_name;
$$;

-- * Con `p_kind` opcional: la versión anterior de la app, que no lo envía, sigue funcionando mientras se despliega.
drop function public.create_concierge(text, text, text);
create function public.create_concierge(
  p_rut text, p_first_name text, p_last_name text, p_kind text default 'regular'
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_can_manage_concierges();
  insert into public.concierges (community_id, rut, first_name, last_name, kind)
  values (
    public.current_community_id(), p_rut, public.title_case_name(p_first_name), public.title_case_name(p_last_name),
    p_kind
  )
  returning id into v_id;
  return v_id;
end;
$$;

drop function public.update_concierge(uuid, text, text, text);
create function public.update_concierge(
  p_id uuid, p_rut text, p_first_name text, p_last_name text, p_kind text default null
) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_concierges();
  update public.concierges
  set rut = p_rut, first_name = public.title_case_name(p_first_name), last_name = public.title_case_name(p_last_name),
      kind = coalesce(p_kind, kind)
  where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'Ese conserje ya no existe.' using errcode = 'P0002';
  end if;
end;
$$;

-- * Pone, cambia o quita (sin ruta) la foto. Devuelve la ruta anterior, para que la app borre ese archivo.
create function public.set_concierge_photo(p_id uuid, p_path text default null) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  perform public.assert_can_manage_concierges();
  select photo_path into v_old from public.concierges
  where id = p_id and community_id = public.current_community_id()
  for update;
  if not found then
    raise exception 'Ese conserje ya no existe.' using errcode = 'P0002';
  end if;
  update public.concierges set photo_path = p_path where id = p_id;
  return v_old;
end;
$$;

-- * Quien se registra en la caseta queda como reemplazo.
create or replace function public.register_concierge_replacement(p_rut text, p_first_name text, p_last_name text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  c public.concierges;
  v_managers uuid[];
begin
  perform public.assert_concierge_booth();
  if not public.valid_concierge_pin(p_pin, v_community) then
    return jsonb_build_object('ok', false, 'message', 'El PIN no tiene el largo correcto.');
  end if;
  select * into c from public.concierges where community_id = v_community and rut = p_rut;
  if found then
    return jsonb_build_object(
      'ok', false,
      'message', case
        when c.status in ('approved', 'pending') then 'Ya estás registrado: elige tu nombre en la lista.'
        else 'Tu registro está dado de baja: pide a la administración que te reactive.'
      end
    );
  end if;

  insert into public.concierges (community_id, rut, first_name, last_name, status, kind)
  values (v_community, p_rut, public.title_case_name(p_first_name), public.title_case_name(p_last_name), 'pending', 'replacement')
  returning * into c;
  insert into public.concierge_pins (concierge_id, pin_hash)
  values (c.id, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)));

  select coalesce(array_agg(p.id), '{}') into v_managers
  from public.people p
  join public.community_settings s on s.community_id = p.community_id
  where p.community_id = v_community and p.active
    and (p.role = 'admin' or (p.role = 'committee' and p.committee_responsible and 'conciergeCommitteeManage' = any (s.enabled_toggles)));
  perform public.notify_people(v_community, v_managers, 'concierge-pending', jsonb_build_object('name', public.concierge_name(c)));

  return jsonb_build_object('ok', true, 'shiftId', public.open_concierge_shift(c.id), 'name', public.concierge_name(c));
end;
$$;

-- * ---------- Un solo conserje de turno por caseta ----------

/**
 * * La caseta tiene un solo equipo: cuando alguien se identifica, el turno que quedó abierto en esa cuenta se cierra (se
 * * fue sin tocar "Terminar mi turno"). Así no aparecen dos de turno ni se le siguen contando horas al que se fue.
 */
create function public.close_booth_shifts(p_person_id uuid) returns void
language sql security definer
set search_path = ''
as $$
  update public.concierge_shifts set ended_at = now()
  where person_id = p_person_id and ended_at is null and ends_at > now();
$$;
revoke execute on function public.close_booth_shifts from public, anon, authenticated;

create or replace function public.open_concierge_shift(p_concierge_id uuid) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id();
  v_community text := public.current_community_id();
  v_id uuid;
begin
  perform public.close_booth_shifts(v_person);
  insert into public.concierge_shifts (community_id, concierge_id, person_id, ends_at)
  values (v_community, p_concierge_id, v_person, public.next_shift_change(v_community))
  returning id into v_id;
  return v_id;
end;
$$;

-- * Lo mismo al identificarse con la huella.
create or replace function public.complete_concierge_passkey_verification(p_id uuid, p_credential_id text, p_sign_count bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.concierge_passkey_requests := public.open_concierge_passkey_request(p_id, 'verify');
  v_shift uuid;
begin
  update public.concierge_passkeys
  set sign_count = greatest(sign_count, p_sign_count), last_used_at = now()
  where concierge_id = r.concierge_id and credential_id = p_credential_id;
  if not found then
    raise exception 'Esa huella no es la registrada para este conserje.' using errcode = '42501';
  end if;
  perform public.close_booth_shifts(r.person_id);
  insert into public.concierge_shifts (community_id, concierge_id, person_id, ends_at)
  values (r.community_id, r.concierge_id, r.person_id, public.next_shift_change(r.community_id))
  returning id into v_shift;
  update public.concierge_passkey_requests set completed_at = now(), shift_id = v_shift where id = r.id;
  return jsonb_build_object('ok', true, 'shiftId', v_shift);
end;
$$;

-- * ---------- Lo que ven los vecinos ----------

/**
 * * Quién está de turno ahora y quiénes ingresaron hoy (en la zona del condominio). Un turno de noche que empezó ayer
 * * sigue mientras no termina. Solo el primer nombre: el apellido no sale de la base.
 */
create function public.concierges_on_duty()
returns table (id uuid, first_name text, kind text, photo_path text, on_duty_until timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select c.id, split_part(c.first_name, ' ', 1), c.kind, c.photo_path,
    max(s.ends_at) filter (where s.ended_at is null and s.ends_at > now())
  from public.concierge_shifts s
  join public.concierges c on c.id = s.concierge_id
  join public.communities m on m.id = s.community_id
  join public.community_settings cs on cs.community_id = s.community_id
  where s.community_id = public.current_community_id()
    and 'conciergeOnDuty' = any (cs.enabled_toggles)
    and public.concierge_shift_enabled(s.community_id)
    and c.status in ('approved', 'pending')
    and (
      (s.ended_at is null and s.ends_at > now())
      or (s.started_at at time zone m.time_zone)::date = (now() at time zone m.time_zone)::date
    )
  group by c.id
  order by 5 desc nulls last, max(s.started_at) desc;
$$;

-- * La foto de un conserje: la gestión, cualquiera; los demás, solo la de quien aparece en "En la caseta".
create function public.concierge_photo_path(p_id uuid) returns text
language sql stable security definer
set search_path = ''
as $$
  select c.photo_path
  from public.concierges c
  where c.id = p_id
    and c.community_id = public.current_community_id()
    and (public.can_manage_concierges() or exists (select 1 from public.concierges_on_duty() d where d.id = c.id));
$$;

-- * Lo mismo para el archivo: la ruta es <comunidad>/<id del conserje>/<archivo>.
create function public.can_see_concierge_file(p_name text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select split_part(p_name, '/', 1) = public.current_community_id()
    and (
      public.can_manage_concierges()
      or exists (select 1 from public.concierges_on_duty() d where d.photo_path = p_name)
    );
$$;

revoke execute on function public.list_concierges, public.create_concierge, public.update_concierge,
  public.set_concierge_photo, public.concierges_on_duty, public.concierge_photo_path, public.can_see_concierge_file
  from public, anon;
grant execute on function public.list_concierges, public.create_concierge, public.update_concierge,
  public.set_concierge_photo, public.concierges_on_duty, public.concierge_photo_path, public.can_see_concierge_file
  to authenticated;

-- * ---------- Archivos ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('concierges', 'concierges', false, 262144, '{image/webp,image/jpeg}')
on conflict (id) do nothing;

create policy "la foto del conserje de turno la ven los vecinos" on storage.objects
  for select to authenticated
  using (bucket_id = 'concierges' and public.can_see_concierge_file(name));
create policy "la gestión sube fotos de conserjes" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'concierges'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (select public.can_manage_concierges())
  );
create policy "la gestión borra fotos de conserjes" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'concierges'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (select public.can_manage_concierges())
  );

-- * Un archivo sin conserje (foto cambiada o conserje borrado por su plazo) lo barre el cron mensual.
create or replace function public.orphan_photo_files(p_limit integer default 500)
returns table (bucket_id text, name text)
language sql stable security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements', 'logbook', 'concierges')
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.wall_photos w where w.storage_path = o.name or w.thumb_path = o.name
    )
    and not exists (
      select 1 from public.maintenance_photos m where m.storage_path = o.name or m.thumb_path = o.name
    )
    and not exists (
      select 1 from public.pet_photos p where p.storage_path = o.name or p.thumb_path = o.name
    )
    and not exists (
      select 1 from public.parcels e where e.photo_path = o.name or e.photo_thumb_path = o.name
    )
    and not exists (
      select 1 from public.announcement_photos a where a.storage_path = o.name or a.thumb_path = o.name
    )
    and not exists (select 1 from public.announcements d where d.document_path = o.name)
    and not exists (
      select 1 from public.logbook_photos l where l.storage_path = o.name or l.thumb_path = o.name
    )
    and not exists (
      select 1 from public.pet_reports r where r.photo_path = o.name or r.photo_thumb_path = o.name
    )
    and not exists (select 1 from public.concierges c where c.photo_path = o.name)
  order by o.created_at
  limit p_limit;
$$;

drop function public.cloud_usage();
create function public.cloud_usage()
returns table (
  database_bytes bigint, wall_bytes bigint, maintenance_bytes bigint, pets_bytes bigint, parcels_bytes bigint,
  announcements_bytes bigint, logbook_bytes bigint, concierges_bytes bigint
)
language sql stable security definer
set search_path = ''
as $$
  select
    pg_database_size(current_database()),
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'wall'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'maintenance'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'pets'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'parcels'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'announcements'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'logbook'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'concierges'), 0)::bigint
  from storage.objects o
  where (select public.has_any_role('{superadmin}'))
    and o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements', 'logbook', 'concierges')
    and (storage.foldername(o.name))[1] = (select public.current_community_id())
  having (select public.has_any_role('{superadmin}'));
$$;

revoke execute on function public.cloud_usage from public, anon;
grant execute on function public.cloud_usage to authenticated;

create or replace function public.check_cloud_usage() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  s record;
  v_database numeric := pg_database_size(current_database());
  v_photos numeric;
  v_database_percent numeric;
  v_photos_percent numeric;
  warned integer := 0;
begin
  for s in select community_id, cloud_warning_sent from public.community_settings loop
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0) into v_photos
    from storage.objects o
    where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements', 'logbook', 'concierges')
      and (storage.foldername(o.name))[1] = s.community_id;
    v_database_percent := round(v_database / 500000000 * 100, 1);
    v_photos_percent := round(v_photos / 1000000000 * 100, 1);

    if v_database_percent >= 80 or v_photos_percent >= 80 then
      if not s.cloud_warning_sent then
        perform public.notify_people(
          s.community_id,
          array(select id from public.people where community_id = s.community_id and role = 'superadmin' and active),
          'cloud-usage',
          jsonb_build_object('databasePercent', v_database_percent, 'photosPercent', v_photos_percent)
        );
        update public.community_settings set cloud_warning_sent = true where community_id = s.community_id;
        warned := warned + 1;
      end if;
    elsif s.cloud_warning_sent then
      update public.community_settings set cloud_warning_sent = false where community_id = s.community_id;
    end if;
  end loop;
  return warned;
end;
$$;

-- * ---------- Interruptor ----------

-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- * Parten apagados: se guardan en enabled_toggles (`optInFeatures` de src/lib/features.ts).
  v_opt_in constant text[] := '{communityCommitteeEdits,committeeVehicles,committeeModules,committeeAnnouncements,committeeLogbook,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeFingerprint,conciergeOnDuty,conciergeCommitteeManage,conciergeWall,conciergeMaintenance,pushNotices,intercom,residenceCertificatePdf}';
  v_admin_only constant text[] := '{emailNotices,parkingWorkPermit,committeeWall,committeeMaintenance,committeePets}';
begin
  -- * El ingreso y los avisos al celular dependen del dominio y de sus claves: los decide quien mantiene la app.
  if p_key in ('loginPasskey', 'loginTotp', 'pushNotices') and not public.has_any_role('{superadmin}') then
    raise exception 'Solo el super administrador enciende o apaga esta opción.' using errcode = '42501';
  end if;
  if p_key = any (v_opt_in || v_admin_only) then
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'Solo la administración enciende o apaga esta opción.' using errcode = '42501';
    end if;
  elsif not (public.has_any_role('{admin,superadmin}') or public.committee_can('committeeModules')) then
    raise exception 'Sin permiso para encender o apagar módulos.' using errcode = '42501';
  end if;
  if p_enabled and p_key = any (public.plan_keys()) and not exists (
    select 1 from public.community_settings
    where community_id = public.current_community_id() and p_key = any (plan_toggles)
  ) then
    raise exception 'Ese módulo no está contratado.' using errcode = '42501';
  end if;

  if p_key = any (v_opt_in) then
    update public.community_settings
    set enabled_toggles = case
      when not p_enabled then array_remove(enabled_toggles, p_key)
      when p_key = any (enabled_toggles) then enabled_toggles
      else array_append(enabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  else
    update public.community_settings
    set disabled_toggles = case
      when p_enabled then array_remove(disabled_toggles, p_key)
      when p_key = any (disabled_toggles) then disabled_toggles
      else array_append(disabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  end if;
end;
$$;
