-- * Plazos de conservación: la administración elige cuánto se guarda cada dato personal (12, 18, 24 o 36 meses;
-- * la app repite la lista en RETENTION_OPTIONS de lib/retention.ts). 18 meses por defecto; 24 la auditoría y las
-- * personas dadas de baja (iguales: a los 2 años de irse no queda ningún dato suyo, tampoco en la auditoría).
-- * Lo edita la administración (o el super administrador) con la política "administración edita la configuración",
-- * y cada cambio queda en audit_log (community_settings ya está auditada).

-- * Primero los valores, después las restricciones: el condominio parte con los plazos por defecto.
update public.community_settings
set reservation_retention_months = 18,
    visitor_retention_months = 18,
    frequent_visitor_retention_months = 18,
    audit_retention_months = 24;

alter table public.community_settings
  alter column reservation_retention_months set default 18,
  alter column visitor_retention_months set default 18,
  alter column frequent_visitor_retention_months set default 18,
  alter column audit_retention_months set default 24;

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
  add constraint community_settings_reservation_retention_check check (reservation_retention_months in (12, 18, 24, 36)),
  add constraint community_settings_visitor_retention_check check (visitor_retention_months in (12, 18, 24, 36)),
  add constraint community_settings_frequent_visitor_retention_check
    check (frequent_visitor_retention_months in (12, 18, 24, 36)),
  add constraint community_settings_audit_retention_check check (audit_retention_months in (12, 18, 24, 36));

/**
 * * Personas dadas de baja: pasado inactive_person_retention_months (24 por defecto) se borran. Las tablas que
 * * las referencian lo aceptan (sus viviendas, me gusta y apoyos se borran; reservas, publicaciones, solicitudes y
 * * comentarios quedan sin autor). El nombre que copian el muro y la mantención pasa a "Ex residente", y su cuenta
 * * de ingreso (auth.users, con sus passkeys y su app de códigos) también se borra.
 */
alter table public.community_settings
  add column inactive_person_retention_months integer not null default 24
    constraint community_settings_inactive_person_retention_check
    check (inactive_person_retention_months in (12, 18, 24, 36));

alter table public.people add column deactivated_at timestamptz;

-- * Las que ya estaban de baja: desde su último cambio (la mejor fecha que hay).
select set_config('app.skip_audit', 'on', true);
update public.people set deactivated_at = updated_at where not active;
select set_config('app.skip_audit', 'off', true);

-- * Cuándo se dio de baja: se marca al darla de baja y se borra al reactivarla.
create function public.track_people_deactivation() returns trigger
language plpgsql
set search_path = ''
as $$
begin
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

/**
 * * Igual que antes, pero el sistema (sin sesión: el borrado por plazo) puede cambiar el autor de lo ya
 * * publicado; una persona sigue sin poder hacerlo.
 */
create or replace function public.set_wall_author() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.people;
begin
  if tg_op = 'UPDATE' then
    if (select auth.uid()) is null then
      return new;
    end if;
    new.author_id := old.author_id;
    new.author_name := old.author_name;
    new.author_role := old.author_role;
    new.author_unit_id := old.author_unit_id;
    new.author_unit_label := old.author_unit_label;
    return new;
  end if;
  select * into p from public.people where auth_user_id = (select auth.uid()) and active;
  if not found then
    raise exception 'Se necesita una sesión para publicar o comentar.' using errcode = '42501';
  end if;
  new.author_id := p.id;
  new.author_name := p.full_name;
  new.author_role := p.role;
  new.author_unit_label := null;
  if new.author_unit_id is not null then
    select u.label into new.author_unit_label
    from public.units u
    join public.unit_members m on m.unit_id = u.id
    where u.id = new.author_unit_id and m.person_id = p.id;
    if new.author_unit_label is null then
      new.author_unit_id := null;
    end if;
  end if;
  return new;
end;
$$;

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
    and p.deactivated_at < now() - make_interval(months => s.inactive_person_retention_months);
  if cardinality(ids) = 0 then
    return 0;
  end if;

  -- * El borrado por plazo no es una acción de una persona y no debe copiar sus datos a la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  update public.wall_posts set author_name = 'Ex residente', author_unit_id = null, author_unit_label = null
    where author_id = any (ids);
  update public.wall_comments set author_name = 'Ex residente', author_unit_id = null, author_unit_label = null
    where author_id = any (ids);
  update public.maintenance_comments set author_name = 'Ex residente'
    where author_id = any (ids) and author_name is not null;
  update public.maintenance_updates set author_name = 'Ex residente'
    where author_id = any (ids) and author_name is not null;
  delete from auth.users u using public.people p where p.id = any (ids) and u.id = p.auth_user_id;
  delete from public.people where id = any (ids);
  perform set_config('app.skip_audit', 'off', true);
  return cardinality(ids);
end;
$$;

-- ! Solo la corre el sistema (pg_cron), nunca un usuario.
revoke execute on function public.purge_inactive_people from public, anon, authenticated;

select cron.schedule('purge-inactive-people', '50 4 * * *', $$select public.purge_inactive_people()$$);
