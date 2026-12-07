/**
 * * "Avisar a conserjería los cambios de contacto" (contactChangeConcierge, parte apagada): cuando un
 * * vecino cambia su celular o una patente en Mi Perfil, el correo le llega también a conserjería. La
 * * enciende la administración, porque envía datos de los vecinos a más personas.
 */

-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any ('{communityCommitteeEdits,committeeVehicles,contactChangeConcierge}'::text[]) then
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'Solo la administración enciende o apaga esta opción.' using errcode = '42501';
    end if;
    update public.community_settings
    set enabled_toggles = case
      when not p_enabled then array_remove(enabled_toggles, p_key)
      when p_key = any (enabled_toggles) then enabled_toggles
      else array_append(enabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
    return;
  end if;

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

-- * Correo de las cuentas de conserjería (los conserjes ingresan con el buzón compartido de la caseta,
-- * nunca con el personal), solo si la sección está encendida: así la base también respeta el interruptor.
create function public.contact_change_concierge_emails() returns setof text
language sql stable security definer
set search_path = ''
as $$
  select distinct p.email::text from public.people p
  join public.community_settings s on s.community_id = p.community_id
  where p.community_id = public.current_community_id()
    and p.role = 'concierge' and p.active and p.email is not null
    and 'contactChangeConcierge' = any (s.enabled_toggles);
$$;

revoke execute on function public.contact_change_concierge_emails from public, anon;
grant execute on function public.contact_change_concierge_emails to authenticated;
