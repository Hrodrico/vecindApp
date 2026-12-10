/**
 * * Censo de mascotas (módulo "pets"): reemplaza el formulario externo. Cada vivienda registra las suyas (pueden
 * * ser varias) y las ven esa vivienda y el personal (conserjería, comité, administración y super administrador).
 * * Las registran y editan los titulares de la vivienda (propietario, cónyuge o arrendatario) y la administración.
 * * Una mascota perdida la ve todo el condominio mientras siga perdida, con la casa y el contacto de quien la
 * * reportó, y a todos les llega un aviso en la campana (salvo a quien lo silenció en Mi Perfil).
 */
create table public.pets (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  unit_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  species text not null check (species in ('dog', 'cat', 'hamster', 'rabbit', 'turtle', 'ferret', 'other')),
  -- * Solo con species = 'other' (ej: "Loro").
  species_other text check (char_length(btrim(species_other)) between 1 and 40),
  sex text check (sex in ('male', 'female')),
  -- * Solo los perros.
  size text check (size in ('small', 'medium', 'large')),
  -- * Color o señas (ej: "Negro con una mancha blanca en el pecho").
  color text check (char_length(color) <= 120),
  breed text check (char_length(breed) <= 60),
  -- * Mes y año de nacimiento, aproximado: la app calcula la edad (siempre al día, a diferencia de "2 años").
  birth_month date check (birth_month = date_trunc('month', birth_month)::date),
  -- * Inscrita en el Registro Nacional de Mascotas (Ley 21.020); el chip solo si lo está.
  national_registry boolean,
  chip text check (chip ~ '^[0-9]{15}$'),
  last_vaccine_on date,
  -- * Perdida: la marcan report_lost_pet() y mark_pet_found(). El contacto se copia de quien la reportó.
  lost_at timestamptz,
  lost_note text check (char_length(lost_note) <= 300),
  lost_contact_name text,
  lost_contact_phone text,
  -- * Dada de baja (murió o se fue): se conserva pet_retention_months y luego se borra con su foto.
  active boolean not null default true,
  deactivated_at timestamptz,
  check ((species = 'other') = (species_other is not null)),
  check (size is null or species = 'dog'),
  check (chip is null or national_registry),
  check (active or lost_at is null),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade
);

create index pets_unit_idx on public.pets (unit_id);
create index pets_lost_idx on public.pets (community_id) where lost_at is not null;

alter table public.pets enable row level security;

create policy "la vivienda y el personal ven las mascotas; todos, las perdidas" on public.pets
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (select public.is_unit_member(unit_id))
      or (select public.has_any_role('{concierge,committee,admin,superadmin}'))
      or (lost_at is not null and active)
    )
  );

create policy "los titulares y la administración registran mascotas" on public.pets
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and active
    and lost_at is null
    and ((select public.is_unit_holder(unit_id)) or (select public.has_any_role('{admin,superadmin}')))
  );

create policy "los titulares y la administración editan mascotas" on public.pets
  for update to authenticated
  using (
    community_id = (select public.current_community_id())
    and ((select public.is_unit_holder(unit_id)) or (select public.has_any_role('{admin,superadmin}')))
  )
  with check (
    community_id = (select public.current_community_id())
    and ((select public.is_unit_holder(unit_id)) or (select public.has_any_role('{admin,superadmin}')))
  );

-- ! Sin borrar desde la API (se dan de baja) y sin tocar la vivienda ni lo de perdida: eso va por funciones.
revoke all on public.pets from anon, authenticated;
grant select, insert on public.pets to authenticated;
grant update (
  name, species, species_other, sex, size, color, breed, birth_month, national_registry, chip, last_vaccine_on, active
) on public.pets to authenticated;

/**
 * * Fotos de cada mascota (1 a 3, según config.pets.maxPhotosPerPet; la app lo valida): la primera es la
 * * principal. En el bucket "pets": <community_id>/<pet_id>/<id>.webp y su miniatura. La carga inicial puede
 * * no traer fotos.
 */
create table public.pet_photos (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  pet_id uuid not null references public.pets (id) on delete cascade,
  storage_path text not null unique,
  thumb_path text,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  sort_order integer not null default 0 check (sort_order between 0 and 2),
  unique (pet_id, sort_order) deferrable initially immediate
);

alter table public.pet_photos enable row level security;

-- * Se ven si se ve la mascota (el RLS de pets aplica dentro del exists).
create policy "se ven las fotos de las mascotas visibles" on public.pet_photos
  for select to authenticated
  using (exists (select 1 from public.pets p where p.id = pet_id));
create policy "titulares y administración agregan fotos de mascotas" on public.pet_photos
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and exists (
      select 1 from public.pets p
      where p.id = pet_id
        and ((select public.is_unit_holder(p.unit_id)) or (select public.has_any_role('{admin,superadmin}')))
    )
  );
create policy "titulares y administración quitan fotos de mascotas" on public.pet_photos
  for delete to authenticated
  using (
    community_id = (select public.current_community_id())
    and exists (
      select 1 from public.pets p
      where p.id = pet_id
        and ((select public.is_unit_holder(p.unit_id)) or (select public.has_any_role('{admin,superadmin}')))
    )
  );

revoke all on public.pet_photos from anon, authenticated;
grant select, insert, delete on public.pet_photos to authenticated;

-- * Dar de baja marca cuándo (para el plazo) y deja de estar perdida; reactivarla borra la fecha.
create function public.track_pet_deactivation() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.active and not new.active then
    new.deactivated_at := now();
    new.lost_at := null;
    new.lost_note := null;
    new.lost_contact_name := null;
    new.lost_contact_phone := null;
  elsif new.active then
    new.deactivated_at := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.track_pet_deactivation from public, anon, authenticated;

create trigger track_pet_deactivation before update of active on public.pets
  for each row execute function public.track_pet_deactivation();

-- * Auditoría igual que el resto de las tablas editables.
do $$
declare
  t text;
begin
  foreach t in array array['pets', 'pet_photos'] loop
    execute format(
      'alter table public.%I
         add column created_at timestamptz not null default now(),
         add column created_by uuid,
         add column updated_at timestamptz not null default now(),
         add column updated_by uuid',
      t
    );
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_audit_fields()',
      t || '_audit_fields', t
    );
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      t || '_audit_log', t
    );
  end loop;
end;
$$;

/**
 * * Reporta una mascota perdida: los titulares de su vivienda, la conserjería y la administración. El contacto que
 * * ve el condominio es quien la reporta si vive ahí (nombre corto y celular); si la reporta el personal, la
 * * conserjería (sin celular).
 */
create function public.report_lost_pet(p_id uuid, p_note text default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  pet public.pets;
  actor public.people;
begin
  select * into pet from public.pets where id = p_id and community_id = public.current_community_id();
  if not found or not pet.active then
    raise exception 'La mascota no existe o fue dada de baja.' using errcode = 'P0002';
  end if;
  if not (public.is_unit_holder(pet.unit_id) or public.has_any_role('{concierge,committee,admin,superadmin}')) then
    raise exception 'Solo los titulares de la vivienda o la conserjería reportan una mascota perdida.' using errcode = '42501';
  end if;
  select * into actor from public.people where id = public.current_person_id();

  update public.pets
  set lost_at = coalesce(lost_at, now()),
      lost_note = nullif(btrim(p_note), ''),
      lost_contact_name = case when public.is_unit_member(pet.unit_id) then public.short_name(actor.full_name) end,
      lost_contact_phone = case when public.is_unit_member(pet.unit_id) then actor.phone end
  where id = p_id;
end;
$$;

-- * Encontrada: los mismos que la reportan. Deja de verse para el resto del condominio.
create function public.mark_pet_found(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  pet public.pets;
begin
  select * into pet from public.pets where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'La mascota no existe.' using errcode = 'P0002';
  end if;
  if not (public.is_unit_holder(pet.unit_id) or public.has_any_role('{concierge,committee,admin,superadmin}')) then
    raise exception 'Solo los titulares de la vivienda o la conserjería marcan una mascota encontrada.' using errcode = '42501';
  end if;
  update public.pets
  set lost_at = null, lost_note = null, lost_contact_name = null, lost_contact_phone = null
  where id = p_id;
end;
$$;

revoke execute on function public.report_lost_pet, public.mark_pet_found from public, anon;
grant execute on function public.report_lost_pet, public.mark_pet_found to authenticated;

-- * Avisos de mascotas perdidas: cada persona los silencia en Mi Perfil (como los del muro). Sin fila, los recibe.
alter table public.notification_settings add column pets boolean not null default true;

create function public.set_own_pet_notifications(p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor public.people;
begin
  select * into actor from public.people where id = public.current_person_id() and active;
  if not found then
    raise exception 'Inicia sesión para cambiar tus avisos.' using errcode = '42501';
  end if;
  insert into public.notification_settings (person_id, community_id, pets)
  values (actor.id, actor.community_id, p_enabled)
  on conflict (person_id) do update set pets = excluded.pets, updated_at = now();
end;
$$;

revoke execute on function public.set_own_pet_notifications from public, anon;
grant execute on function public.set_own_pet_notifications to authenticated;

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
    'pet-lost'
  )
);

-- * Al reportarla perdida, a todo el condominio (salvo quien la reporta y quien silenció estos avisos).
create function public.notify_pet_lost() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.lost_at is null or old.lost_at is not null then
    return null;
  end if;
  perform public.notify_people(
    new.community_id,
    array(
      select id from public.people
      where community_id = new.community_id and active
        and not exists (
          select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.pets
        )
    ),
    'pet-lost',
    jsonb_build_object(
      'petId', new.id,
      'name', new.name,
      'species', new.species,
      'unitLabel', (select label from public.units where id = new.unit_id)
    )
  );
  return null;
end;
$$;

revoke execute on function public.notify_pet_lost from public, anon, authenticated;

create trigger notify_pet_lost after update of lost_at on public.pets
  for each row execute function public.notify_pet_lost();

/**
 * * Fotos en un bucket privado propio, como las del muro y la mantención: las sirve la app con la sesión de quien
 * * las pide, después de comprobar que puede ver la mascota (RLS de pets).
 */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pets', 'pets', false, 2097152, '{image/webp,image/jpeg}')
on conflict (id) do nothing;

create policy "miembros ven las fotos de mascotas" on storage.objects
  for select to authenticated
  using (bucket_id = 'pets' and (storage.foldername(name))[1] = (select public.current_community_id()));
create policy "miembros suben fotos de mascotas" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pets' and (storage.foldername(name))[1] = (select public.current_community_id()));
-- * Al quitar una foto se borra su archivo: quien la subió, los titulares de esa mascota o la administración.
create policy "titulares y administración borran fotos de mascotas" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'pets'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (
      owner_id = (select auth.uid())::text
      or (select public.has_any_role('{admin,superadmin}'))
      or exists (
        select 1 from public.pets p
        where p.id::text = (storage.foldername(name))[2] and public.is_unit_holder(p.unit_id)
      )
    )
  );

-- * Plazo de las mascotas dadas de baja (lo elige la administración en Plazos de conservación).
alter table public.community_settings
  add column pet_retention_months integer not null default 12
    constraint community_settings_pet_retention_check check (pet_retention_months in (12, 18, 24, 36));

/**
 * * Borra las mascotas dadas de baja pasado su plazo. Sus fotos quedan sin registro y las borra el cron mensual
 * * de la app (orphan_photo_files(): Supabase no deja borrar archivos de Storage por SQL).
 */
create function public.purge_old_pets() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform set_config('app.skip_audit', 'on', true);
  with gone as (
    delete from public.pets p
    using public.community_settings s
    where s.community_id = p.community_id
      and not p.active
      and p.deactivated_at < now() - make_interval(months => s.pet_retention_months)
    returning p.id
  )
  select count(*) into deleted from gone;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

revoke execute on function public.purge_old_pets from public, anon, authenticated;

select cron.schedule('purge-old-pets', '0 5 * * 0', $$select public.purge_old_pets()$$);

-- * Los archivos sin registro también se buscan en el bucket de mascotas.
create or replace function public.orphan_photo_files(p_limit integer default 500)
returns table (bucket_id text, name text)
language sql stable security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('wall', 'maintenance', 'pets')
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
  order by o.created_at
  limit p_limit;
$$;

-- * El espacio usado suma las fotos de mascotas (cambia lo que devuelve: se recrea).
drop function public.cloud_usage();
create function public.cloud_usage()
returns table (database_bytes bigint, wall_bytes bigint, maintenance_bytes bigint, pets_bytes bigint)
language sql stable security definer
set search_path = ''
as $$
  select
    pg_database_size(current_database()),
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'wall'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'maintenance'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'pets'), 0)::bigint
  from storage.objects o
  where (select public.has_any_role('{superadmin}'))
    and o.bucket_id in ('wall', 'maintenance', 'pets')
    and (storage.foldername(o.name))[1] = (select public.current_community_id())
  having (select public.has_any_role('{superadmin}'));
$$;

revoke execute on function public.cloud_usage from public, anon;
grant execute on function public.cloud_usage to authenticated;

-- * El aviso del 80 % también cuenta las fotos de mascotas.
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
    where o.bucket_id in ('wall', 'maintenance', 'pets') and (storage.foldername(o.name))[1] = s.community_id;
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
