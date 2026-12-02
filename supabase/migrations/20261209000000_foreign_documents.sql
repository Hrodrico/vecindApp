/**
 * * Personas extranjeras sin RUT chileno (ej: una visita de paso o un residente temporal): en vez del
 * * RUT se guarda su pasaporte o documento (letras y números, sin separadores, en mayúsculas).
 */

-- * Visitas: RUT o documento extranjero, siempre uno de los dos (conserjería identifica a quien entra).
alter table public.visitor_entries alter column rut drop not null;
alter table public.visitor_entries add column foreign_id text check (foreign_id ~ '^[A-Z0-9]{4,20}$');
alter table public.visitor_entries
  add constraint visitor_entries_document_check check ((rut is null) <> (foreign_id is null));
-- * Visitas frecuentes: también se reconocen por su documento.
create index visitor_entries_foreign_id_idx on public.visitor_entries (community_id, foreign_id, entered_at desc)
  where foreign_id is not null;

-- * Vecinos: el documento es opcional, como el RUT, pero nunca los dos.
alter table public.people add column foreign_id text check (foreign_id ~ '^[A-Z0-9]{4,20}$');
alter table public.people add constraint people_document_check check (rut is null or foreign_id is null);
alter table public.people add constraint people_community_id_foreign_id_key unique (community_id, foreign_id);
