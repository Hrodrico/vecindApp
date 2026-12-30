/**
 * * Baja con autorización: una mascota que registró la administración (ej: el arrendatario no quiso hacerlo) no la saca
 * * del censo su casa por su cuenta. La casa pide la baja con un motivo y la administración la autoriza o no.
 * * Las que registra la propia casa siguen igual. Si la familia se va o se muda, la mascota sale o se va con ella.
 */
alter table public.pets add column managed boolean not null default false;
comment on column public.pets.managed is 'La baja la autoriza la administración: la registró ella o lo activó en la ficha.';

-- * La marca la pone la base, venga lo que venga en el registro. Sin sesión (carga inicial), queda sin marcar.
create function public.mark_managed_pet() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.managed := coalesce(public.has_any_role('{admin,superadmin}') and not public.is_unit_member(new.unit_id), false);
  return new;
end;
$$;
revoke execute on function public.mark_managed_pet from public, anon, authenticated;
create trigger mark_managed_pet before insert on public.pets
  for each row execute function public.mark_managed_pet();

/**
 * ! Sin `security definer`: así sabe si el cambio viene directo de la API (`authenticated`) o de una función que ya
 * ! validó (autorizar la baja, dar de baja a la familia, arrendar la casa), que corre como su dueño.
 */
create function public.guard_managed_pet() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'La baja de esta mascota la autoriza la administración: pídela desde su ficha.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_managed_pet from public, anon, authenticated;
create trigger guard_managed_pet before update of active on public.pets
  for each row when (old.managed and old.active and not new.active)
  execute function public.guard_managed_pet();

-- * ---------- Solicitudes de baja ----------

create table public.pet_removals (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  reason text not null check (reason in ('died', 'rehomed', 'not-ours', 'other')),
  note text check (char_length(btrim(note)) between 1 and 200),
  -- * Nombre corto de quien la pidió.
  requested_by text not null,
  closed_at timestamptz,
  -- * inactive: salió del censo por otro camino (ej: la familia se fue).
  outcome text check (outcome in ('approved', 'rejected', 'inactive')),
  -- * Por qué no se autorizó.
  reply text check (char_length(btrim(reply)) between 1 and 200),
  -- * Cuándo llegó a la casa actual, si la mascota se mudó con su familia.
  moved_at timestamptz,
  check (reason <> 'other' or note is not null),
  check ((closed_at is null) = (outcome is null)),
  check (outcome is distinct from 'rejected' or reply is not null)
);
create unique index pet_removals_open_idx on public.pet_removals (pet_id) where closed_at is null;
create index pet_removals_pet_idx on public.pet_removals (pet_id);
create index pet_removals_community_idx on public.pet_removals (community_id);

do $$
begin
  alter table public.pet_removals
    add column created_at timestamptz not null default now(),
    add column created_by uuid,
    add column updated_at timestamptz not null default now(),
    add column updated_by uuid;
  create trigger pet_removals_audit_fields before insert or update on public.pet_removals
    for each row execute function public.set_audit_fields();
  create trigger pet_removals_audit_log after insert or update or delete on public.pet_removals
    for each row execute function public.write_audit_log();
end;
$$;

alter table public.pet_removals enable row level security;
create policy "los titulares y la administración ven las solicitudes de baja" on public.pet_removals
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{admin,superadmin}'))
      or exists (select 1 from public.pets p where p.id = pet_id and public.is_unit_holder(p.unit_id))
    )
  );
-- * Si la mascota siguió en la casa, quien llegó después no lee lo que pidió la familia anterior.
create policy "nadie ve lo de quien vivió antes en la casa" on public.pet_removals
  as restrictive for select to authenticated
  using (
    created_by = (select public.current_person_id())
    or greatest(created_at, moved_at) >= coalesce(
      (
        select ((select public.current_unit_returns()) ->> p.unit_id::text)::timestamptz
        from public.pets p where p.id = pet_id
      ),
      '-infinity'
    )
  );
-- ! Sin escribir directo: todo pasa por las funciones.
revoke all on public.pet_removals from anon, authenticated;
grant select (id, community_id, pet_id, reason, note, requested_by, closed_at, outcome, reply, created_at)
  on public.pet_removals to authenticated;

-- * ---------- Notificaciones (solo la campana) ----------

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
    'pet-notice-reply',
    'pet-report',
    'pet-report-reviewed',
    'pet-reminder',
    'pet-managed',
    'pet-removal-requested',
    'pet-removal-reviewed'
  )
);

-- * Los titulares que viven en la casa: el resto puede ser menor de edad.
create function public.pet_holders(p_unit_id uuid) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.person_id), '{}')
  from public.unit_members m
  join public.people p on p.id = m.person_id and p.active
  where m.unit_id = p_unit_id
    and m.relation in ('owner', 'owner_spouse', 'tenant')
    and public.lives_in_unit(m.relation, m.unit_id);
$$;
revoke execute on function public.pet_holders from public, anon, authenticated;

create function public.notify_managed_pet() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.notify_people(
    new.community_id, public.pet_holders(new.unit_id), 'pet-managed',
    jsonb_build_object('petId', new.id, 'name', new.name, 'registered', tg_op = 'INSERT')
  );
  return null;
end;
$$;
revoke execute on function public.notify_managed_pet from public, anon, authenticated;
create trigger notify_registered_pet after insert on public.pets
  for each row when (new.managed) execute function public.notify_managed_pet();
create trigger notify_managed_pet after update of managed on public.pets
  for each row when (new.managed and not old.managed) execute function public.notify_managed_pet();

-- * ---------- Pedir y responder ----------

/** Un titular de la casa pide la baja. Le llega a la administración. */
create function public.request_pet_removal(p_pet_id uuid, p_reason text, p_note text default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  pet public.pets;
  v_note text := nullif(btrim(p_note), '');
begin
  -- * Bloquea la ficha: dos solicitudes a la vez dejarían dos abiertas.
  select * into pet from public.pets
  where id = p_pet_id and community_id = public.current_community_id()
  for update;
  if not found or not pet.active or not public.is_unit_holder(pet.unit_id) then
    raise exception 'La mascota no existe o fue dada de baja.' using errcode = 'P0002';
  end if;
  if not pet.managed then
    raise exception 'Esta mascota la puedes dar de baja sin pedir autorización.' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in ('died', 'rehomed', 'not-ours', 'other') then
    raise exception 'Elige un motivo.' using errcode = '22023';
  end if;
  if p_reason = 'other' and v_note is null then
    raise exception 'Escribe el motivo.' using errcode = '22023';
  end if;
  if exists (select 1 from public.pet_removals where pet_id = pet.id and closed_at is null) then
    raise exception 'Ya hay una solicitud: la administración la está revisando.' using errcode = '22023';
  end if;

  insert into public.pet_removals (community_id, pet_id, reason, note, requested_by)
  select pet.community_id, pet.id, p_reason, v_note, public.short_name(full_name)
  from public.people where id = public.current_person_id();

  perform public.notify_people(
    pet.community_id, public.administration_people(pet.community_id), 'pet-removal-requested',
    jsonb_build_object(
      'petId', pet.id, 'name', pet.name, 'reason', p_reason,
      'unitLabel', (select label from public.units where id = pet.unit_id)
    )
  );
end;
$$;

/** La administración la autoriza (sale del censo) o no, con el porqué. Les llega a los titulares. */
create function public.review_pet_removal(p_id uuid, p_approve boolean, p_reply text default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  request public.pet_removals;
  pet public.pets;
  v_reply text := nullif(btrim(p_reply), '');
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración responde una solicitud de baja.' using errcode = '42501';
  end if;
  if p_approve is null then
    raise exception 'Elige si la autorizas.' using errcode = '22023';
  end if;
  if not p_approve and v_reply is null then
    raise exception 'Escribe por qué no se autoriza.' using errcode = '22023';
  end if;
  update public.pet_removals
  set closed_at = now(), outcome = case when p_approve then 'approved' else 'rejected' end, reply = v_reply
  where id = p_id and community_id = public.current_community_id() and closed_at is null
  returning * into request;
  if not found then
    raise exception 'Esta solicitud ya se respondió.' using errcode = '22023';
  end if;
  select * into pet from public.pets where id = request.pet_id;
  if p_approve then
    update public.pets set active = false where id = pet.id and active;
  end if;
  perform public.notify_people(
    pet.community_id, public.pet_holders(pet.unit_id), 'pet-removal-reviewed',
    jsonb_build_object('petId', pet.id, 'name', pet.name, 'approved', p_approve, 'reply', v_reply)
  );
end;
$$;

/** La administración exige (o deja de exigir) su autorización para la baja de una mascota que ya está en el censo. */
create function public.set_pet_managed(p_pet_id uuid, p_managed boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración cambia quién autoriza la baja.' using errcode = '42501';
  end if;
  if not p_managed and exists (select 1 from public.pet_removals where pet_id = p_pet_id and closed_at is null) then
    raise exception 'Responde primero la solicitud de baja.' using errcode = '22023';
  end if;
  update public.pets set managed = p_managed
  where id = p_pet_id and community_id = public.current_community_id() and active;
  if not found then
    raise exception 'La mascota no existe o fue dada de baja.' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.request_pet_removal, public.review_pet_removal, public.set_pet_managed from public, anon;
grant execute on function public.request_pet_removal, public.review_pet_removal, public.set_pet_managed to authenticated;

-- * Salió del censo por otro camino: la solicitud ya no corre.
create function public.close_pet_removal_on_change() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.pet_removals set closed_at = now(), outcome = 'inactive'
  where pet_id = new.id and closed_at is null;
  return null;
end;
$$;
revoke execute on function public.close_pet_removal_on_change from public, anon, authenticated;
create trigger close_pet_removal_on_change after update of active on public.pets
  for each row when (old.active and not new.active) execute function public.close_pet_removal_on_change();

-- * En una mudanza, sus solicitudes van con la familia: las sigue viendo en la casa nueva.
create function public.move_pet_removals() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.pet_removals set moved_at = now() where pet_id = new.id;
  return null;
end;
$$;
revoke execute on function public.move_pet_removals from public, anon, authenticated;
create trigger move_pet_removals after update of unit_id on public.pets
  for each row when (old.unit_id is distinct from new.unit_id) execute function public.move_pet_removals();

-- * ---------- Limpieza ----------

/** Borra los avisos y las solicitudes de baja cerrados con el plazo de las mascotas dadas de baja (pet_retention_months). */
create or replace function public.purge_old_pet_notices() returns integer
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
  delete from public.pet_removals r
  using public.community_settings s
  where s.community_id = r.community_id
    and r.closed_at < now() - make_interval(months => s.pet_retention_months);
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;
