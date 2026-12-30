/**
 * * Avisos a la casa de una mascota (anda suelta, está en la caseta, sin correa, dejó fecas…). A diferencia de
 * * "perdida", que ve todo el condominio, le llegan solo a su vivienda: un aviso general diría que la casa está sola.
 * * Los envían la conserjería, la administración y el comité habilitado (can_view_pets()).
 * ! La vivienda nunca sabe quién avisó: `created_by` no se puede leer desde la API (solo queda en la auditoría).
 */
create table public.pet_notices (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  reason text not null check (reason in ('loose', 'held', 'leash', 'waste', 'trespass', 'other')),
  note text check (char_length(btrim(note)) between 1 and 200),
  -- * Alguien de la casa respondió "Voy en camino" (nombre corto, para que la caseta deje de llamar).
  on_way_at timestamptz,
  on_way_name text,
  closed_at timestamptz,
  /**
   * * resolved: lo cerró la casa; not-ours: dijo que no es la suya; closed: lo cerró el personal; replaced: hay uno
   * * más nuevo; lost: se reportó perdida; inactive: la dieron de baja; expired: nadie lo cerró en una semana.
   */
  outcome text check (outcome in ('resolved', 'not-ours', 'closed', 'replaced', 'lost', 'inactive', 'expired')),
  check (reason <> 'other' or note is not null),
  check ((closed_at is null) = (outcome is null)),
  check ((on_way_at is null) = (on_way_name is null))
);

-- * Un solo aviso abierto por mascota: el nuevo reemplaza al anterior.
create unique index pet_notices_open_idx on public.pet_notices (pet_id) where closed_at is null;
create index pet_notices_pet_idx on public.pet_notices (pet_id);
create index pet_notices_community_idx on public.pet_notices (community_id);

do $$
begin
  alter table public.pet_notices
    add column created_at timestamptz not null default now(),
    add column created_by uuid,
    add column updated_at timestamptz not null default now(),
    add column updated_by uuid;
  create trigger pet_notices_audit_fields before insert or update on public.pet_notices
    for each row execute function public.set_audit_fields();
  create trigger pet_notices_audit_log after insert or update or delete on public.pet_notices
    for each row execute function public.write_audit_log();
end;
$$;

alter table public.pet_notices enable row level security;

-- * La casa y la caseta ven el abierto; los anteriores, solo la administración (para hablar con el dueño con fechas).
create policy "la casa y el personal ven el aviso abierto; la administración, todos" on public.pet_notices
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{admin,superadmin}'))
      or (
        closed_at is null
        and (
          (select public.can_view_pets())
          or exists (select 1 from public.pets p where p.id = pet_id and public.is_unit_member(p.unit_id))
        )
      )
    )
  );

-- ! Sin `created_by` ni `updated_by`, y sin escribir directo: todo pasa por las funciones.
revoke all on public.pet_notices from anon, authenticated;
grant select (id, community_id, pet_id, reason, note, on_way_at, on_way_name, closed_at, outcome, created_at)
  on public.pet_notices to authenticated;

-- * ---------- Notificaciones ----------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
  kind in (
    'maintenance-status',
    'maintenance-reply',
    'maintenance-urgent',
    'frequent-requested',
    'frequent-plate-requested',
    'frequent-removed',
    'frequent-plate-removed',
    'frequent-reviewed',
    'reservation-cancelled',
    'secure-login-reset',
    'contact-change',
    'wall-post',
    'cloud-usage',
    'concierge-pending',
    'pet-lost',
    'pet-found',
    'parcel-arrived',
    'parcel-reminder',
    'parcel-picked-up',
    'parcel-closed',
    'parcel-not-mine',
    'parcel-refused',
    'parcel-unclaimed',
    'frequent-arrived',
    'pass-arrived',
    'contractor-authorized',
    'work-permit-requested',
    'work-permit-granted',
    'work-permit-extended',
    'work-permit-cancelled',
    'committee-responsible',
    'announcement',
    'announcement-alert',
    'logbook-complaint',
    'downtime-scheduled',
    'downtime-reminder',
    'certificate-issued',
    'pet-notice',
    'pet-notice-reply'
  )
);

-- * Los dos llegan también al celular. La app repite la lista en pushText() (lib/push.ts).
create or replace function public.is_push_kind(p_kind text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_kind like 'parcel-%'
    or p_kind in (
      'pet-lost', 'pet-found', 'pet-notice', 'pet-notice-reply', 'frequent-arrived', 'pass-arrived',
      'announcement-alert', 'downtime-reminder'
    );
$$;

-- * ---------- Enviar, responder y cerrar ----------

/**
 * * Avisa a la casa de una mascota. Llega a todos los que viven ahí, aunque hayan silenciado "Mascotas perdidas":
 * * se trata de la suya. Reemplaza al aviso abierto, si lo hay.
 */
create function public.send_pet_notice(p_pet_id uuid, p_reason text, p_note text default null) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  pet public.pets;
  v_note text := nullif(btrim(p_note), '');
  v_id uuid;
begin
  if not public.can_view_pets() then
    raise exception 'Solo la conserjería y la administración avisan a la casa de una mascota.' using errcode = '42501';
  end if;
  -- * Bloquea la ficha: dos avisos a la vez dejarían dos abiertos.
  select * into pet from public.pets
  where id = p_pet_id and community_id = public.current_community_id()
  for update;
  if not found or not pet.active then
    raise exception 'La mascota no existe o fue dada de baja.' using errcode = 'P0002';
  end if;
  if p_reason = 'leash' and pet.species <> 'dog' then
    raise exception 'El aviso de la correa es solo para perros.' using errcode = '22023';
  end if;
  if p_reason = 'other' and v_note is null then
    raise exception 'Escribe qué pasó.' using errcode = '22023';
  end if;

  update public.pet_notices set closed_at = now(), outcome = 'replaced'
  where pet_id = pet.id and closed_at is null;

  insert into public.pet_notices (community_id, pet_id, reason, note)
  values (pet.community_id, pet.id, p_reason, v_note)
  returning id into v_id;

  perform public.notify_people(
    pet.community_id,
    array(
      select m.person_id from public.unit_members m
      join public.people p on p.id = m.person_id and p.active
      where m.unit_id = pet.unit_id
    ),
    'pet-notice',
    jsonb_build_object('noticeId', v_id, 'petId', pet.id, 'name', pet.name, 'reason', p_reason, 'note', v_note)
  );
  return v_id;
end;
$$;

/** Responde alguien de la casa: "on-way" (sigue abierto), "resolved" o "not-ours". Le llega a quien envió el aviso. */
create function public.answer_pet_notice(p_id uuid, p_answer text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  notice public.pet_notices;
  pet public.pets;
  v_name text;
begin
  select * into notice from public.pet_notices
  where id = p_id and community_id = public.current_community_id()
  for update;
  if found then
    select * into pet from public.pets where id = notice.pet_id;
  end if;
  if pet.id is null or not public.is_unit_member(pet.unit_id) then
    raise exception 'El aviso no existe.' using errcode = 'P0002';
  end if;
  if notice.closed_at is not null then
    raise exception 'Este aviso ya se cerró.' using errcode = '22023';
  end if;
  if p_answer not in ('on-way', 'resolved', 'not-ours')
    or (p_answer = 'on-way' and notice.reason not in ('loose', 'held'))
    -- * Si la tiene la caseta, la cierra ella al entregarla.
    or (p_answer = 'resolved' and notice.reason = 'held')
  then
    raise exception 'Esa respuesta no corresponde a este aviso.' using errcode = '22023';
  end if;

  select public.short_name(full_name) into v_name from public.people where id = public.current_person_id();
  if p_answer = 'on-way' then
    if notice.on_way_at is not null then
      return;
    end if;
    update public.pet_notices set on_way_at = now(), on_way_name = v_name where id = notice.id;
  else
    update public.pet_notices set closed_at = now(), outcome = p_answer where id = notice.id;
  end if;

  perform public.notify_people(
    notice.community_id,
    array[notice.created_by],
    'pet-notice-reply',
    jsonb_build_object(
      'petId', pet.id, 'name', pet.name, 'answer', p_answer, 'by', v_name,
      'unitLabel', (select label from public.units where id = pet.unit_id)
    )
  );
end;
$$;

/** Lo cierra el personal (ej: la entregó, o la casa avisó por teléfono). */
create function public.close_pet_notice(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_view_pets() then
    raise exception 'Solo la conserjería y la administración cierran un aviso.' using errcode = '42501';
  end if;
  update public.pet_notices set closed_at = now(), outcome = 'closed'
  where id = p_id and community_id = public.current_community_id() and closed_at is null;
end;
$$;

revoke execute on function public.send_pet_notice, public.answer_pet_notice, public.close_pet_notice from public, anon;
grant execute on function public.send_pet_notice, public.answer_pet_notice, public.close_pet_notice to authenticated;

-- * Cerrado el aviso, el de la campana lo dice.
create function public.resolve_pet_notice_notifications() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.notifications set data = data || jsonb_build_object('resolved', true)
  where kind = 'pet-notice' and data ->> 'noticeId' = new.id::text;
  return null;
end;
$$;
revoke execute on function public.resolve_pet_notice_notifications from public, anon, authenticated;
create trigger resolve_pet_notice_notifications after update on public.pet_notices
  for each row when (old.closed_at is null and new.closed_at is not null)
  execute function public.resolve_pet_notice_notifications();

-- * Reportada perdida o dada de baja, el aviso a la casa ya no corre.
create function public.close_pet_notice_on_change() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.pet_notices
  set closed_at = now(), outcome = case when new.active then 'lost' else 'inactive' end
  where pet_id = new.id and closed_at is null;
  return null;
end;
$$;
revoke execute on function public.close_pet_notice_on_change from public, anon, authenticated;
create trigger close_pet_notice_on_change after update on public.pets
  for each row when ((old.active and not new.active) or (old.lost_at is null and new.lost_at is not null))
  execute function public.close_pet_notice_on_change();

-- * ---------- Limpieza ----------

/** Cierra los que nadie cerró en una semana. */
create function public.expire_pet_notices() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  expired integer;
begin
  update public.pet_notices set closed_at = now(), outcome = 'expired'
  where closed_at is null and created_at < now() - interval '7 days';
  get diagnostics expired = row_count;
  return expired;
end;
$$;

/** Borra los avisos cerrados con el mismo plazo de las mascotas dadas de baja (pet_retention_months). */
create function public.purge_old_pet_notices() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform set_config('app.skip_audit', 'on', true);
  delete from public.pet_notices n
  using public.community_settings s
  where s.community_id = n.community_id
    and n.closed_at < now() - make_interval(months => s.pet_retention_months);
  get diagnostics deleted = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;
revoke execute on function public.expire_pet_notices, public.purge_old_pet_notices from public, anon, authenticated;

select cron.schedule('expire-pet-notices', '35 5 * * *', $$select public.expire_pet_notices()$$);
select cron.schedule('purge-old-pet-notices', '40 5 * * 0', $$select public.purge_old_pet_notices()$$);
