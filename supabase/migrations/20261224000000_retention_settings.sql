-- * Plazos de conservación: la administración elige cuánto se guarda cada dato personal (12, 18, 24 o 48 meses;
-- * la app repite la lista en RETENTION_OPTIONS de lib/retention.ts). 18 meses por defecto.
-- * Lo edita la administración (o el super administrador) con la política "administración edita la configuración",
-- * y cada cambio queda en audit_log (community_settings ya está auditada).

-- * Primero los valores (18), después las restricciones: los anteriores (12 y 24) también son opciones válidas,
-- * pero el condominio parte con el plazo por defecto.
update public.community_settings
set reservation_retention_months = 18,
    visitor_retention_months = 18,
    frequent_visitor_retention_months = 18,
    audit_retention_months = 18;

alter table public.community_settings
  alter column reservation_retention_months set default 18,
  alter column visitor_retention_months set default 18,
  alter column frequent_visitor_retention_months set default 18,
  alter column audit_retention_months set default 18;

-- * Las restricciones anteriores (entre 1 y 120) se reemplazan por las opciones.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.community_settings'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ~ '_retention_months'
  loop
    execute format('alter table public.community_settings drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.community_settings
  add constraint community_settings_reservation_retention_check check (reservation_retention_months in (12, 18, 24, 48)),
  add constraint community_settings_visitor_retention_check check (visitor_retention_months in (12, 18, 24, 48)),
  add constraint community_settings_frequent_visitor_retention_check
    check (frequent_visitor_retention_months in (12, 18, 24, 48)),
  add constraint community_settings_audit_retention_check check (audit_retention_months in (12, 18, 24, 48));

/**
 * * Personas dadas de baja: pasado inactive_person_retention_months (48 por defecto) se anonimizan. No se borran:
 * * reservas, publicaciones, solicitudes y visitas frecuentes las referencian, y el historial debe seguir
 * * leyéndose ("Persona dada de baja"). Se borran su nombre, documento, correo, teléfono, sus viviendas y su
 * * cuenta de ingreso (auth.users, con sus passkeys y su app de códigos).
 */
alter table public.community_settings
  add column inactive_person_retention_months integer not null default 48
    constraint community_settings_inactive_person_retention_check
    check (inactive_person_retention_months in (12, 18, 24, 48));

alter table public.people
  add column deactivated_at timestamptz,
  add column anonymized_at timestamptz;

-- * Las que ya estaban de baja: desde su último cambio (la mejor fecha que hay).
select set_config('app.skip_audit', 'on', true);
update public.people set deactivated_at = updated_at where not active;
select set_config('app.skip_audit', 'off', true);

-- * Cuándo se dio de baja: se marca al darla de baja y se borra al reactivarla. Una anonimizada no se reactiva.
create function public.track_people_deactivation() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.active and old.anonymized_at is not null then
    raise exception 'Esta persona ya fue anonimizada: agrégala de nuevo.' using errcode = '42501';
  end if;
  if old.active and not new.active then
    new.deactivated_at := now();
  elsif new.active then
    new.deactivated_at := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.track_people_deactivation from public, anon, authenticated;

create trigger track_people_deactivation before update of active on public.people
  for each row execute function public.track_people_deactivation();

create function public.purge_inactive_people() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  ids uuid[];
begin
  select coalesce(array_agg(p.id), '{}') into ids
  from public.people p
  join public.community_settings s on s.community_id = p.community_id
  where not p.active
    and p.anonymized_at is null
    and p.deactivated_at < now() - make_interval(months => s.inactive_person_retention_months);
  if cardinality(ids) = 0 then
    return 0;
  end if;

  -- * El borrado por plazo no es una acción de una persona y no debe copiar sus datos a la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  delete from auth.users u using public.people p where p.id = any (ids) and u.id = p.auth_user_id;
  delete from public.unit_members m where m.person_id = any (ids);
  update public.people
  set full_name = 'Persona dada de baja',
      rut = null,
      foreign_id = null,
      email = null,
      phone = null,
      auth_user_id = null,
      anonymized_at = now()
  where id = any (ids);
  perform set_config('app.skip_audit', 'off', true);
  return cardinality(ids);
end;
$$;

-- ! Solo la corre el sistema (pg_cron), nunca un usuario.
revoke execute on function public.purge_inactive_people from public, anon, authenticated;

select cron.schedule('purge-inactive-people', '50 4 * * *', $$select public.purge_inactive_people()$$);
