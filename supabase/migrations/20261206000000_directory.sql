-- * Directorio de la comunidad: contactos por grupo, cuenta para pagos, documentos e información útil.
-- * Lo ve todo el condominio (vecinos y personal); lo mantienen comité, administración y super administrador.
-- ! Tiene nombres, teléfonos y la cuenta bancaria: por eso vive en la base (con RLS) y no en el repo público.

-- * Grupo del directorio, ej: Comité, Administración, Conserjería. Su correo o teléfono es el del grupo como tal.
create table public.directory_groups (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 60),
  email text check (length(email) <= 120),
  phone text check (length(phone) <= 30),
  sort_order integer not null default 0,
  unique (community_id, id)
);

-- * Persona de contacto. No apunta a people: puede ser alguien de fuera (ej: la empresa de administración).
create table public.directory_contacts (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  group_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  -- * Cargo, ej: "Presidenta" o "Tesorero".
  role_title text check (length(role_title) <= 60),
  -- * Vivienda como se muestra (ej: "Casa 33"), si vive en el condominio.
  unit_label text check (length(unit_label) <= 60),
  phone text check (length(phone) <= 30),
  email text check (length(email) <= 120),
  sort_order integer not null default 0,
  foreign key (community_id, group_id) references public.directory_groups (community_id, id) on delete cascade
);

create index directory_contacts_group_idx on public.directory_contacts (group_id, sort_order);

-- * Cuenta para transferir gastos comunes y otros pagos: una por condominio.
create table public.directory_bank_accounts (
  community_id text primary key references public.communities (id) on delete cascade,
  holder text not null check (length(trim(holder)) between 1 and 120),
  tax_id text not null check (length(trim(tax_id)) between 1 and 20),
  bank text not null check (length(trim(bank)) between 1 and 60),
  account_type text not null check (length(trim(account_type)) between 1 and 60),
  account_number text not null check (length(trim(account_number)) between 1 and 40)
);

-- * Enlace a un documento o formulario externo (reglamento, censos, encuestas).
create table public.directory_links (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 120),
  url text not null check (url ~ '^https://' and length(url) <= 500),
  description text check (length(description) <= 200),
  sort_order integer not null default 0
);

-- * Información práctica, ej: cómo pedir un certificado de residencia.
create table public.directory_notes (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 2000),
  sort_order integer not null default 0
);

create index directory_groups_idx on public.directory_groups (community_id, sort_order);
create index directory_links_idx on public.directory_links (community_id, sort_order);
create index directory_notes_idx on public.directory_notes (community_id, sort_order);

alter table public.directory_groups enable row level security;
alter table public.directory_contacts enable row level security;
alter table public.directory_bank_accounts enable row level security;
alter table public.directory_links enable row level security;
alter table public.directory_notes enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['directory_groups', 'directory_contacts', 'directory_bank_accounts', 'directory_links', 'directory_notes'] loop
    execute format(
      'create policy "miembros ven el directorio" on public.%I
         for select to authenticated using (community_id = (select public.current_community_id()))',
      t
    );
    -- ! with check repite el perfil: en `for all`, un insert solo evalúa with check.
    execute format(
      'create policy "comité y administración mantienen el directorio" on public.%I
         for all to authenticated
         using (community_id = (select public.current_community_id()) and (select public.has_any_role(''{committee,admin,superadmin}'')))
         with check (community_id = (select public.current_community_id()) and (select public.has_any_role(''{committee,admin,superadmin}'')))',
      t
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    -- * Auditoría como el resto: quién cambió un teléfono o la cuenta bancaria, y qué había antes.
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
