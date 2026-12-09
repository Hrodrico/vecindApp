/**
 * * Las tareas de borrado por plazo pasan de diarias a semanales (domingos, misma hora: madrugada en Chile).
 * * Los plazos son de meses: borrar hasta 6 días después no cambia nada para la persona ni para la Ley 21.719,
 * * y así la base trabaja una vez por semana. cron.schedule() con el mismo nombre reemplaza el horario.
 * ! El aviso del espacio en la nube (check-cloud-usage) sigue diario: avisa, no borra.
 */
select cron.schedule('purge-old-parking-reservations', '30 4 * * 0', $$select public.purge_old_parking_reservations()$$);
select cron.schedule('purge-old-visitor-entries', '40 4 * * 0', $$select public.purge_old_visitor_entries()$$);
select cron.schedule('purge-old-audit-log', '45 4 * * 0', $$select public.purge_old_audit_log()$$);
select cron.schedule('purge-inactive-people', '50 4 * * 0', $$select public.purge_inactive_people()$$);
select cron.schedule('purge-old-frequent-visitors', '50 4 * * 0', $$select public.purge_old_frequent_visitors()$$);
select cron.schedule('purge-old-notifications', '55 4 * * 0', $$select public.purge_old_notifications()$$);
