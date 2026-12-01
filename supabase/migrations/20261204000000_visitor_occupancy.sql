-- * Mejoras de visitas: la visita que llega sin reserva a un estacionamiento de visitas lo ocupa
-- * (conserjería crea la reserva a nombre de la vivienda) y búsqueda por patente o RUT.

/**
 * * Conserjería, administración y super administrador registran la ocupación de una visita: una reserva
 * * de la vivienda que la recibe, desde que llega y por el máximo de horas (la app lo calcula). Queda a
 * * nombre de quien la registró (person_id) y se libera al registrar la salida. La restricción de
 * * exclusión sigue impidiendo que choque con otra reserva.
 */
create policy "el personal registra la ocupación de una visita" on public.parking_reservations
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and (select public.has_any_role('{concierge,admin,superadmin}'))
    and person_id = (select public.current_person_id())
    and cancelled_at is null
    and exists (
      select 1 from public.parking_spots s
      where s.community_id = parking_reservations.community_id and s.id = parking_reservations.spot_id and s.active
    )
  );

-- * Visitas frecuentes: al escribir la patente o el RUT se completan los datos de su último ingreso.
create index visitor_entries_plate_idx on public.visitor_entries (community_id, plate, entered_at desc) where plate is not null;
create index visitor_entries_rut_idx on public.visitor_entries (community_id, rut, entered_at desc);
