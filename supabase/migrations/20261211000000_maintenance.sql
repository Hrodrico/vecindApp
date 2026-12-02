/**
 * * Mantención: vecinos y personal reportan problemas y el comité y la administración les hacen
 * * seguimiento (Abierta → En progreso → Resuelta, o Descartada).
 * * Dos tipos: de un espacio común (basureros rotos, luminaria quemada, tapa de alcantarillado…), que
 * * ve todo el condominio, y de una vivienda (un problema entre una casa y la comunidad), que ven esa
 * * vivienda, quien la reportó y la gestión (comité, administración y super administrador).
 */

create type public.maintenance_status as enum ('open', 'in_progress', 'resolved', 'discarded');
create type public.maintenance_scope as enum ('common', 'unit');
create type public.maintenance_priority as enum ('normal', 'urgent');

create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  -- * Id de la categoría en config.maintenance.categories (la etiqueta vive en la config del condominio).
  category text not null check (category ~ '^[a-z0-9-]{1,40}$'),
  priority public.maintenance_priority not null default 'normal',
  scope public.maintenance_scope not null,
  -- * Solo en las de una vivienda: es la vivienda que la ve (en las comunes no se guarda, por privacidad).
  unit_id uuid,
  -- * Quién la reportó: lo copia la base de la sesión (nadie reporta a nombre de otro).
  reporter_id uuid references public.people (id) on delete set null,
  reporter_name text,
  status public.maintenance_status not null default 'open',
  -- * Responsable que anota la gestión (ej: "Conserjería" o el nombre de un proveedor).
  assignee text check (char_length(assignee) <= 120),
  started_at timestamptz,
  resolved_at timestamptz,
  unique (community_id, id),
  check ((scope = 'unit') = (unit_id is not null)),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade
);

create index maintenance_requests_list_idx on public.maintenance_requests (community_id, status, id);
create index maintenance_requests_unit_idx on public.maintenance_requests (unit_id) where unit_id is not null;

-- * Historial: cada cambio de estado con su nota, para que quien reportó vea el avance.
create table public.maintenance_updates (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  request_id uuid not null,
  status public.maintenance_status not null,
  note text check (char_length(note) <= 500),
  author_id uuid references public.people (id) on delete set null,
  author_name text,
  foreign key (community_id, request_id) references public.maintenance_requests (community_id, id) on delete cascade
);

create index maintenance_updates_request_idx on public.maintenance_updates (request_id);

-- * Proveedor y costo, aparte: solo los ve la gestión (en la misma tabla, RLS no oculta columnas).
create table public.maintenance_costs (
  request_id uuid primary key,
  community_id text not null,
  provider text check (char_length(provider) <= 120),
  -- * Pesos chilenos, sin decimales.
  amount integer check (amount >= 0),
  foreign key (community_id, request_id) references public.maintenance_requests (community_id, id) on delete cascade
);

create table public.maintenance_photos (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  request_id uuid not null,
  -- * Ruta en el bucket "maintenance": <community_id>/<request_id>/<id>.webp
  storage_path text not null unique,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  sort_order integer not null default 0 check (sort_order >= 0),
  unique (request_id, sort_order),
  foreign key (community_id, request_id) references public.maintenance_requests (community_id, id) on delete cascade
);

/**
 * * Completa quién reporta (o anota un cambio) con la persona de la sesión. Al editar no cambia.
 * * En las solicitudes, además, marca cuándo empezó y terminó el trabajo según el estado.
 */
create function public.set_maintenance_author() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.people;
begin
  if tg_table_name = 'maintenance_requests' and tg_op = 'UPDATE' then
    new.reporter_id := old.reporter_id;
    new.reporter_name := old.reporter_name;
    if new.status is distinct from old.status then
      if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
      if new.status in ('resolved', 'discarded') then new.resolved_at := now(); end if;
      if new.status in ('open', 'in_progress') then new.resolved_at := null; end if;
    end if;
    return new;
  end if;

  -- * Sin sesión (seed, SQL Editor, importación): se respeta lo indicado.
  if (select auth.uid()) is null then
    return new;
  end if;
  select * into p from public.people where auth_user_id = (select auth.uid()) and active;
  if not found then
    raise exception 'Se necesita una sesión para reportar o actualizar una solicitud.' using errcode = '42501';
  end if;
  if tg_table_name = 'maintenance_requests' then
    new.reporter_id := p.id;
    new.reporter_name := p.full_name;
  else
    new.author_id := p.id;
    new.author_name := p.full_name;
  end if;
  return new;
end;
$$;

revoke execute on function public.set_maintenance_author from public, anon, authenticated;

create trigger maintenance_requests_author before insert or update on public.maintenance_requests
  for each row execute function public.set_maintenance_author();
create trigger maintenance_updates_author before insert on public.maintenance_updates
  for each row execute function public.set_maintenance_author();

alter table public.maintenance_requests enable row level security;
alter table public.maintenance_updates enable row level security;
alter table public.maintenance_costs enable row level security;
alter table public.maintenance_photos enable row level security;

-- * Ver: las comunes, todo el condominio; las de una vivienda, esa vivienda, quien la reportó y la gestión.
create policy "el condominio ve las comunes; la vivienda, las suyas" on public.maintenance_requests
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      scope = 'common'
      or (select public.is_unit_member(unit_id))
      or reporter_id = (select public.current_person_id())
      or (select public.has_any_role('{committee,admin,superadmin}'))
    )
  );

-- * Reportar: todos. Una de vivienda, solo para la propia (el personal puede reportarla por una casa).
create policy "vecinos y personal reportan" on public.maintenance_requests
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and status = 'open'
    and assignee is null
    and (
      scope = 'common'
      or (select public.is_unit_member(unit_id))
      or (select public.has_any_role('{concierge,committee,admin,superadmin}'))
    )
  );

create policy "la gestión actualiza solicitudes" on public.maintenance_requests
  for update to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')))
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')));

create policy "la gestión borra solicitudes" on public.maintenance_requests
  for delete to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')));

-- * El historial y las fotos se ven si se ve su solicitud (el RLS de la solicitud aplica dentro del exists).
create policy "se ve el historial de las solicitudes visibles" on public.maintenance_updates
  for select to authenticated
  using (exists (select 1 from public.maintenance_requests r where r.id = request_id));
create policy "la gestión anota el historial" on public.maintenance_updates
  for insert to authenticated
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')));

create policy "la gestión ve y anota proveedor y costo" on public.maintenance_costs
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')))
  -- ! with check repite el perfil: en `for all`, un insert solo evalúa with check.
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')));

create policy "se ven las fotos de las solicitudes visibles" on public.maintenance_photos
  for select to authenticated
  using (exists (select 1 from public.maintenance_requests r where r.id = request_id));
create policy "quien reportó y la gestión agregan fotos" on public.maintenance_photos
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and exists (
      select 1 from public.maintenance_requests r
      where r.id = request_id
        and (r.reporter_id = (select public.current_person_id()) or (select public.has_any_role('{committee,admin,superadmin}')))
    )
  );
create policy "la gestión quita fotos" on public.maintenance_photos
  for delete to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')));

grant select, insert, update, delete on public.maintenance_requests, public.maintenance_updates,
  public.maintenance_costs, public.maintenance_photos to authenticated;

-- * Auditoría igual que el resto de las tablas editables (ver migración de auditoría).
do $$
declare
  t text;
begin
  foreach t in array array['maintenance_requests', 'maintenance_updates', 'maintenance_costs', 'maintenance_photos'] loop
    execute format(
      'alter table public.%I
         add column if not exists created_at timestamptz not null default now(),
         add column if not exists created_by uuid,
         add column if not exists updated_at timestamptz not null default now(),
         add column if not exists updated_by uuid',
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
 * * Cambia el estado de una solicitud en un solo paso: estado, responsable, nota en el historial y,
 * * si se indican, proveedor y costo. Security invoker: las políticas deciden (solo la gestión).
 */
create function public.change_maintenance_status(
  p_id uuid,
  p_status public.maintenance_status,
  p_note text default null,
  p_assignee text default null,
  p_provider text default null,
  p_amount integer default null
) returns void
language plpgsql security invoker
set search_path = ''
as $$
declare
  v_community text;
begin
  update public.maintenance_requests
  set status = p_status, assignee = coalesce(nullif(btrim(p_assignee), ''), assignee)
  where id = p_id
  returning community_id into v_community;
  if not found then
    raise exception 'La solicitud no existe o no puedes gestionarla.' using errcode = '42501';
  end if;

  insert into public.maintenance_updates (community_id, request_id, status, note)
  values (v_community, p_id, p_status, nullif(btrim(p_note), ''));

  if nullif(btrim(p_provider), '') is not null or p_amount is not null then
    insert into public.maintenance_costs (request_id, community_id, provider, amount)
    values (p_id, v_community, nullif(btrim(p_provider), ''), p_amount)
    on conflict (request_id) do update
      set provider = coalesce(excluded.provider, public.maintenance_costs.provider),
          amount = coalesce(excluded.amount, public.maintenance_costs.amount);
  end if;
end;
$$;

revoke execute on function public.change_maintenance_status from public, anon;
grant execute on function public.change_maintenance_status to authenticated;

/**
 * * Fotos en un bucket privado propio (como las del muro): las sirve la app con la sesión de quien las
 * * pide, después de comprobar que puede ver la solicitud (RLS de maintenance_photos).
 */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('maintenance', 'maintenance', false, 2097152, '{image/webp,image/jpeg}')
on conflict (id) do nothing;

create policy "miembros ven las fotos de mantención" on storage.objects
  for select to authenticated
  using (bucket_id = 'maintenance' and (storage.foldername(name))[1] = (select public.current_community_id()));
create policy "miembros suben fotos de mantención" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'maintenance' and (storage.foldername(name))[1] = (select public.current_community_id()));
create policy "la gestión borra fotos de mantención" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'maintenance'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (owner_id = (select auth.uid())::text or (select public.has_any_role('{committee,admin,superadmin}')))
  );
