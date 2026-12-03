/**
 * * Certificado de residencia: quien lo pide elige para quién (él u otra persona de su vivienda) y la
 * * solicitud lleva nombre y RUT (o documento) de cada una.
 * ! Un vecino solo lee su propia fila de people: esta función le entrega nombre y documento de las
 * ! personas activas de su vivienda, y de ninguna otra.
 */
create function public.unit_household(p_unit_id uuid)
returns table (id uuid, full_name text, rut text, foreign_id text)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.rut, p.foreign_id
  from public.unit_members m
  join public.people p on p.id = m.person_id and p.active
  where m.unit_id = p_unit_id
    and m.community_id = public.current_community_id()
    and public.is_unit_member(p_unit_id)
  order by p.full_name;
$$;

revoke execute on function public.unit_household from public, anon;
grant execute on function public.unit_household to authenticated;

/**
 * * Correo compartido del comité (lo leen todos sus integrantes): copia de las solicitudes, si el
 * * condominio enciende "Copia al comité". Es institucional, como el de la administración del directorio.
 */
alter table public.community_settings
  add column committee_email extensions.citext check (committee_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- * Lo cambia la gestión desde Administración (el update directo de community_settings es solo de administración).
create function public.set_committee_email(p_email text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{committee,admin,superadmin}') then
    raise exception 'Sin permiso para cambiar el correo del comité.' using errcode = '42501';
  end if;
  update public.community_settings
  set committee_email = nullif(btrim(p_email), '')
  where community_id = public.current_community_id();
end;
$$;

revoke execute on function public.set_committee_email from public, anon;
grant execute on function public.set_committee_email to authenticated;
