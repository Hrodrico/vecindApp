/**
 * * Registro rápido "sin identificar": solo un repartidor o un transporte, cuando hay apuro (a veces
 * * tampoco trae cédula chilena). Queda sin nombre ni documento, pero con algo para rastrearlo: la
 * * patente o, si viene a pie o en bicicleta, una descripción (ej: "Rappi, bicicleta roja").
 * * El resto de las visitas se sigue identificando siempre: nombre, apellido y RUT o pasaporte.
 */
alter table public.visitor_entries
  add column unidentified boolean not null default false,
  add column description text check (length(trim(description)) between 1 and 80);

alter table public.visitor_entries
  alter column first_name drop not null,
  alter column last_name drop not null;

alter table public.visitor_entries drop constraint visitor_entries_document_check;

alter table public.visitor_entries add constraint visitor_entries_identity_check check (
  case
    when unidentified then
      kind in ('delivery', 'ride')
      and first_name is null and last_name is null and rut is null and foreign_id is null
      and (plate is not null or description is not null)
    else
      first_name is not null and last_name is not null and (rut is null) <> (foreign_id is null)
  end
);
