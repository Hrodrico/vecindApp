/**
 * * Bloquear a una persona conflictiva (solo el super administrador): por ejemplo, alguien del comité con mala
 * * relación con el resto, para que no borre información ni deje comentarios desafortunados.
 * *
 * * - Queda como vecino sin voz: pierde todo permiso de gestión (has_any_role() la trata como vecina) y no
 * *   comenta, no da me gusta ni apoya solicitudes. Sigue entrando y usando lo de su vivienda.
 * * - Solo se bloquea a vecinos (vecino, comité, encargado de eventos). Al personal se le da de baja en Equipo,
 * *   que también es solo del super administrador.
 * * - Va en una tabla aparte porque RLS no oculta columnas: la administración y el comité leen `people` y no
 * *   deben saber quién está bloqueado (el conflicto puede ser con ellos). Solo la lee el super administrador.
 */
create table public.blocked_people (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  person_id uuid not null unique references public.people (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create trigger blocked_people_audit_fields before insert or update on public.blocked_people
  for each row execute function public.set_audit_fields();
create trigger blocked_people_audit_log after insert or update or delete on public.blocked_people
  for each row execute function public.write_audit_log();

-- ! Solo se bloquea a un vecino de la misma comunidad, y nunca a uno mismo.
create function public.guard_blocked_people() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  target public.people;
begin
  select * into target from public.people where id = new.person_id;
  if target.id is null or target.community_id <> new.community_id then
    raise exception 'La persona no es de esta comunidad.' using errcode = '23514';
  end if;
  if target.role not in ('resident', 'committee', 'events') then
    raise exception 'Solo se bloquea a vecinos; al personal se le da de baja en Equipo.' using errcode = '23514';
  end if;
  if target.id = public.current_person_id() then
    raise exception 'No puedes bloquearte a ti mismo.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_blocked_people from public, anon, authenticated;

create trigger blocked_people_guard before insert or update on public.blocked_people
  for each row execute function public.guard_blocked_people();

alter table public.blocked_people enable row level security;

create policy "solo el super administrador ve a los bloqueados" on public.blocked_people
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{superadmin}')));
create policy "solo el super administrador bloquea" on public.blocked_people
  for insert to authenticated
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{superadmin}')));
create policy "solo el super administrador desbloquea" on public.blocked_people
  for delete to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{superadmin}')));

grant select, insert, delete on public.blocked_people to authenticated;

-- * ¿Está bloqueada la persona de la sesión? Para que la app le muestre el aviso (la tabla no la puede leer).
create function public.current_person_blocked() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.blocked_people b where b.person_id = public.current_person_id());
$$;

revoke execute on function public.current_person_blocked from public, anon;
grant execute on function public.current_person_blocked to authenticated;

/**
 * * Bloqueada, la persona vale como vecina en todos los permisos: has_any_role() es la puerta de cada política
 * * y función de gestión, así que no hace falta tocarlas una por una.
 */
create or replace function public.has_any_role(roles public.app_role[]) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (
      select (
        case when exists (select 1 from public.blocked_people b where b.person_id = p.id)
          then 'resident'::public.app_role
          else p.role
        end
      ) = any (roles)
      from public.people p
      where p.auth_user_id = (select auth.uid()) and p.active and public.session_verified()
    ),
    false
  );
$$;

/**
 * * Sin voz: no comenta, no da me gusta ni apoya solicitudes. Un trigger (y no una política) lo cubre también
 * * cuando escribe una función, como reabrir una solicitud con un comentario.
 */
create function public.reject_blocked_author() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if public.current_person_blocked() then
    raise exception 'Tu cuenta tiene acceso limitado: no puedes comentar ni reaccionar.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.reject_blocked_author from public, anon, authenticated;

create trigger wall_comments_reject_blocked before insert on public.wall_comments
  for each row execute function public.reject_blocked_author();
create trigger wall_likes_reject_blocked before insert on public.wall_likes
  for each row execute function public.reject_blocked_author();
create trigger maintenance_comments_reject_blocked before insert on public.maintenance_comments
  for each row execute function public.reject_blocked_author();
create trigger maintenance_supports_reject_blocked before insert on public.maintenance_supports
  for each row execute function public.reject_blocked_author();
