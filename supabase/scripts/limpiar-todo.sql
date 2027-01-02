-- ! LIMPIEZA NIVEL 2: TODO. Deja la base vacía, solo con el esquema (migraciones), funciones y tareas
-- ! programadas. Borra para siempre todos los datos, incluidas las cuentas de ingreso (auth.users).
-- ! Se ejecuta a mano en el SQL Editor (nunca va en supabase/migrations). Antes, respalda la base.
--
-- * Uso: al clonar el proyecto para otra comunidad (repo y base), para empezar sin los datos de la anterior.
-- * Las fotos de Storage no se borran por SQL (quedarían archivos huérfanos): vacía los buckets `wall`,
-- * `maintenance`, `parcels`, `announcements`, `logbook`, `pets` y `concierges` en el panel de Supabase (Storage → bucket → Empty bucket).
-- * Después, en este orden: crear la comunidad (private/<id>/community.sql), la carga inicial
-- * (npm run db:residents) y el directorio (npm run db:directory). Ver docs/arquitectura.md.

begin;

-- ! Para ejecutarlo, cambia 'no' por 'si' en la línea siguiente.
select set_config('limpieza.confirmar', 'no', true);

do $$
begin
  if current_setting('limpieza.confirmar') <> 'si' then
    raise exception 'Limpieza no confirmada: cambia ''no'' por ''si'' en set_config para ejecutarla.';
  end if;
end;
$$;

-- * Todas las tablas de la app (public). TRUNCATE no dispara los triggers de auditoría por fila.
truncate table
  -- Movimientos (lo mismo que limpiar-movimientos.sql).
  public.visitor_entries,
  public.visitor_passes,
  public.parking_reservations,
  public.parking_work_permits,
  public.parking_usage_monthly,
  public.indicator_months,
  public.indicator_unit_sign_ins,
  public.wall_comments,
  public.wall_likes,
  public.wall_photos,
  public.wall_posts,
  public.upcoming_events,
  public.maintenance_supports,
  public.maintenance_comments,
  public.maintenance_costs,
  public.maintenance_photos,
  public.maintenance_updates,
  public.maintenance_requests,
  public.expected_parcels,
  public.parcels,
  public.logbook_photos,
  public.logbook_entry_versions,
  public.logbook_entries,
  public.logbook_phrases,
  public.announcement_reads,
  public.announcement_photos,
  public.announcement_units,
  public.announcements,
  public.announcement_templates,
  public.notifications,
  public.concierge_passkey_requests,
  public.concierge_shifts,
  public.downtimes,
  public.audit_log,
  public.residence_certificates,
  -- Tablas base de la comunidad.
  public.certificate_signatures,
  public.certificate_logos,
  public.certificate_settings,
  public.wall_tags,
  public.pet_photos,
  public.pet_notices,
  public.pet_reports,
  public.pet_reminders,
  public.pet_removals,
  public.pets,
  public.frequent_visitor_plates,
  public.frequent_visitors,
  public.concierge_pins,
  public.concierge_passkeys,
  public.concierge_privacy_reads,
  public.concierges,
  public.blocked_people,
  public.privacy_notice_reads,
  public.vehicles,
  public.notification_settings,
  public.indicator_favorites,
  public.push_subscriptions,
  public.unit_arrivals,
  public.unit_members,
  public.people,
  public.units,
  public.parking_spots,
  public.directory_contacts,
  public.directory_groups,
  public.directory_links,
  public.directory_notes,
  public.directory_bank_accounts,
  public.community_settings,
  public.communities;

-- * Cuentas de ingreso de la comunidad anterior (sus identidades y sesiones se borran en cascada).
delete from auth.users;

commit;

-- * Verificación: debe quedar todo en 0.
select 'comunidades' as tabla, count(*) from public.communities
union all select 'personas', count(*) from public.people
union all select 'viviendas', count(*) from public.units
union all select 'cuentas', count(*) from auth.users;
