-- * Núcleo: condominios, viviendas, personas, su relación con cada vivienda y vehículos.
-- * Un mismo proyecto de Supabase sirve a varios condominios: todo lleva community_id (= SITE_ID).

create extension if not exists citext with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- * Mismos valores que ResidentRole en src/types/content.ts.
create type public.app_role as enum ('resident', 'committee', 'concierge', 'admin', 'superadmin');

-- * Relación con la vivienda (la planilla de la administración: Copropietario, Cónyuge copropietario, Arrendatario).
create type public.unit_relation as enum ('owner', 'owner_spouse', 'tenant', 'other');

create table public.communities (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null,
  time_zone text not null default 'America/Santiago',
  created_at timestamptz not null default now()
);

-- * Lo que la administración ajusta desde la app (el resto vive en src/sites/<id>/config.ts).
create table public.community_settings (
  community_id text primary key references public.communities (id) on delete cascade,
  -- * Módulos y secciones apagados desde la app (ToggleKey). Lo que no aparece, sigue encendido.
  disabled_toggles text[] not null default '{}',
  -- * Reservas más antiguas se resumen en parking_usage_monthly y se borran (ver migración de estacionamientos).
  reservation_retention_months integer not null default 12 check (reservation_retention_months between 1 and 120),
  -- * La auditoría (audit_log) se borra pasado este plazo: tiene datos personales.
  audit_retention_months integer not null default 24 check (audit_retention_months between 1 and 120),
  -- * Remitente de los correos de la app (primer acceso, reservas, avisos).
  email_from_name text,
  email_from_address extensions.citext,
  email_reply_to extensions.citext,
  updated_at timestamptz not null default now()
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  -- * Identificador estable, ej: "casa-1" (el mismo que usa el modo demo).
  code text not null check (code ~ '^[a-z0-9-]+$'),
  label text not null,
  -- * Prorrateo de gastos comunes ("común asignado" en la planilla).
  ownership_share numeric(12, 10) check (ownership_share >= 0),
  created_at timestamptz not null default now(),
  unique (community_id, code),
  unique (community_id, id)
);

-- * Lista de correos habilitados: solo quien está aquí (activo y con correo) puede crear su cuenta.
create table public.people (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  -- * Se completa solo al crear la cuenta (trigger en auth.users). Una cuenta, una persona.
  auth_user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) > 0),
  rut text,
  email extensions.citext,
  phone text,
  role public.app_role not null default 'resident',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (community_id, email),
  unique (community_id, rut),
  unique (community_id, id)
);

-- * Una persona puede estar en varias viviendas (ej: copropietario de tres casas) y una vivienda tiene varias personas.
create table public.unit_members (
  community_id text not null,
  unit_id uuid not null,
  person_id uuid not null,
  relation public.unit_relation not null,
  primary key (unit_id, person_id),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade,
  foreign key (community_id, person_id) references public.people (community_id, id) on delete cascade
);

create index unit_members_person_idx on public.unit_members (person_id);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  unit_id uuid not null,
  -- * Patente sin espacios ni guiones, en mayúsculas.
  plate text not null check (plate ~ '^[A-Z0-9]{4,8}$'),
  created_at timestamptz not null default now(),
  unique (community_id, plate),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade
);

create index vehicles_unit_idx on public.vehicles (unit_id);

-- * Funciones para RLS. security definer: leen people sin quedar sujetas a su propio RLS (evita recursión).

create function public.current_person_id() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select id from public.people where auth_user_id = (select auth.uid()) and active;
$$;

create function public.current_community_id() returns text
language sql stable security definer
set search_path = ''
as $$
  select community_id from public.people where auth_user_id = (select auth.uid()) and active;
$$;

create function public.has_any_role(roles public.app_role[]) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select role = any (roles) from public.people where auth_user_id = (select auth.uid()) and active),
    false
  );
$$;

create function public.is_unit_member(p_unit_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.unit_members um
    join public.people p on p.id = um.person_id
    where um.unit_id = p_unit_id and p.auth_user_id = (select auth.uid()) and p.active
  );
$$;

revoke execute on function public.current_person_id, public.current_community_id, public.has_any_role, public.is_unit_member from public, anon;
grant execute on function public.current_person_id, public.current_community_id, public.has_any_role, public.is_unit_member to authenticated;

-- * RLS: nada es público (anon no tiene permisos). Cada condominio solo ve lo suyo.

alter table public.communities enable row level security;
alter table public.community_settings enable row level security;
alter table public.units enable row level security;
alter table public.people enable row level security;
alter table public.unit_members enable row level security;
alter table public.vehicles enable row level security;

create policy "miembros ven su condominio" on public.communities
  for select to authenticated using (id = (select public.current_community_id()));

create policy "miembros ven la configuración" on public.community_settings
  for select to authenticated using (community_id = (select public.current_community_id()));

create policy "administración edita la configuración" on public.community_settings
  for update to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()));

create policy "miembros ven las viviendas" on public.units
  for select to authenticated using (community_id = (select public.current_community_id()));

create policy "administración gestiona viviendas" on public.units
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()));

-- ! Datos personales (RUT, teléfono): cada uno ve los suyos; el personal ve todos los del condominio.
create policy "cada uno se ve y el personal ve a todos" on public.people
  for select to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{concierge,admin,superadmin}')))
  );

create policy "administración gestiona personas" on public.people
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()));

create policy "cada uno ve sus viviendas y el personal todas" on public.unit_members
  for select to authenticated
  using (
    person_id = (select public.current_person_id())
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{concierge,admin,superadmin}')))
  );

create policy "administración gestiona vínculos" on public.unit_members
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()));

create policy "la vivienda y el personal ven sus vehículos" on public.vehicles
  for select to authenticated
  using (
    (select public.is_unit_member(unit_id))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{concierge,admin,superadmin}')))
  );

-- * Los vecinos mantienen las patentes de su vivienda.
create policy "la vivienda gestiona sus vehículos" on public.vehicles
  for all to authenticated
  using (
    (select public.is_unit_member(unit_id))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  )
  with check (community_id = (select public.current_community_id()));

-- * Permisos explícitos: el proyecto no otorga acceso automático a la API.
grant select on public.communities to authenticated;
grant select, update on public.community_settings to authenticated;
grant select, insert, update, delete on public.units, public.people, public.unit_members, public.vehicles to authenticated;

-- * Datos de contacto propios: el vecino no edita su perfil ni su correo directamente (lo hace la administración o el login).
create function public.update_my_contact(p_phone text) returns void
language sql security definer
set search_path = ''
as $$
  update public.people set phone = nullif(trim(p_phone), '') where auth_user_id = (select auth.uid()) and active;
$$;

revoke execute on function public.update_my_contact from public, anon;
grant execute on function public.update_my_contact to authenticated;

-- * Módulos encendidos/apagados desde la app: comité, administración y super administrador (modules:manage).
create function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{committee,admin,superadmin}') then
    raise exception 'Sin permiso para encender o apagar módulos.' using errcode = '42501';
  end if;
  update public.community_settings
  set disabled_toggles = case
    when p_enabled then array_remove(disabled_toggles, p_key)
    when p_key = any (disabled_toggles) then disabled_toggles
    else array_append(disabled_toggles, p_key)
  end
  where community_id = public.current_community_id();
end;
$$;

revoke execute on function public.set_toggle_enabled from public, anon;
grant execute on function public.set_toggle_enabled to authenticated;
