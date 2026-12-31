-- ! LIMPIEZA NIVEL 1: MOVIMIENTOS. Borra para siempre lo que se genera al usar la app.
-- ! Se ejecuta a mano en el SQL Editor (nunca va en supabase/migrations). Antes, respalda la base.
--
-- * Borra: reservas y su historial mensual, permisos por obra, visitas y sus autorizaciones, muro (publicaciones, fotos, me gusta, comentarios),
-- * próximo evento, solicitudes de mantención (con sus fotos, historial, preguntas, costos y apoyos),
-- * encomiendas y sus anuncios, avisos (con quién los leyó), el libro de novedades (con sus fotos y correcciones),
-- * avisos a la casa de una mascota, notificaciones, turnos de conserjería (con los QR de la huella) y la auditoría.
-- * Conserva (tablas base): comunidad y su configuración, viviendas, personas y sus cuentas, patentes,
-- * estacionamientos, directorio, etiquetas del muro, visitas frecuentes (el libro de conserjería) y los
-- * conserjes de la caseta con su PIN y su huella, el censo de mascotas, los avisos rápidos y las frases del libro de novedades.
-- * Las fotos de Storage no se borran por SQL (quedarían archivos huérfanos): vacía los buckets `wall`,
-- * `maintenance`, `parcels`, `announcements` y `logbook` en el panel de Supabase (Storage → bucket → Empty bucket).
-- * Uso: tras pruebas con datos de ejemplo, o al partir de cero con los mismos vecinos.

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

-- * TRUNCATE no dispara los triggers de auditoría por fila: la limpieza no llena audit_log.
truncate table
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
  public.announcement_reads,
  public.announcement_photos,
  public.announcement_units,
  public.announcements,
  public.residence_certificates,
  public.pet_notices,
  public.pet_reports,
  public.pet_reminders,
  public.pet_removals,
  public.notifications,
  public.concierge_passkey_requests,
  public.concierge_shifts,
  public.downtimes,
  public.audit_log;

commit;

-- * Verificación: todo en 0.
select 'reservas' as tabla, count(*) from public.parking_reservations
union all select 'visitas', count(*) from public.visitor_entries
union all select 'muro', count(*) from public.wall_posts
union all select 'mantención', count(*) from public.maintenance_requests
union all select 'encomiendas', count(*) from public.parcels
union all select 'avisos', count(*) from public.announcements
union all select 'libro de novedades', count(*) from public.logbook_entries
union all select 'certificados', count(*) from public.residence_certificates
union all select 'notificaciones', count(*) from public.notifications
union all select 'indicadores', count(*) from public.indicator_months
union all select 'auditoría', count(*) from public.audit_log;
