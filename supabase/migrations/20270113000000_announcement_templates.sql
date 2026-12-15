/**
 * * Avisos rápidos: lo que la caseta publica una y otra vez (ej: "Sala de basura cerrada hasta que pase el camión")
 * * queda escrito y se publica con un toque, con el formulario ya lleno. Los usa quien publica; los escriben la
 * * conserjería, la administración y el super administrador (el comité solo los usa).
 */

/** Escribe los avisos rápidos: la caseta y la administración, con el módulo encendido. */
create function public.can_manage_announcement_templates()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{concierge,admin,superadmin}') and public.can_publish_announcements();
$$;

revoke execute on function public.can_manage_announcement_templates from public, anon;
grant execute on function public.can_manage_announcement_templates to authenticated;

create table public.announcement_templates (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  kind text not null check (kind in ('works', 'service', 'lost_found', 'notice')),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  body text not null default '' check (char_length(body) <= 2000),
  -- * Días a la vista desde que se publica (0: solo hoy; 1: hasta mañana).
  visible_days integer not null default 0 check (visible_days between 0 and 30),
  push boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- * El título no se repite, sin importar mayúsculas: es lo que se toca para elegirlo.
create unique index announcement_templates_title_idx on public.announcement_templates (community_id, lower(title));

alter table public.announcement_templates enable row level security;

create policy "quien publica ve los avisos rápidos" on public.announcement_templates
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.can_publish_announcements()));

-- * Un INSERT solo evalúa with check: repite el perfil (ver 20261203000000_fix_insert_policies.sql).
create policy "la caseta y la administración escriben los avisos rápidos" on public.announcement_templates
  for all to authenticated
  using (
    community_id = (select public.current_community_id()) and (select public.can_manage_announcement_templates())
  )
  with check (
    community_id = (select public.current_community_id()) and (select public.can_manage_announcement_templates())
  );

revoke all on public.announcement_templates from anon, authenticated;
grant select, insert, update, delete on public.announcement_templates to authenticated;

create trigger announcement_templates_audit_fields before insert or update on public.announcement_templates
  for each row execute function public.set_audit_fields();
create trigger announcement_templates_audit_log after insert or update or delete on public.announcement_templates
  for each row execute function public.write_audit_log();
