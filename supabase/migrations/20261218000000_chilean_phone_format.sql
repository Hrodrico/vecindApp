/**
 * * Teléfonos chilenos sin el +56: la app los guarda y los muestra como "9 1234 5678" (normalizePhone en
 * * src/lib/contact.ts); los enlaces para llamar y WhatsApp le agregan el 56. Los extranjeros siguen con
 * * "+" y su código de país. Pasa los ya guardados con el formato anterior ("+56 9 1234 5678").
 */
update public.people
  set phone = substr(phone, 5)
  where phone ~ '^\+56 \d \d{4} \d{4}$';

update public.visitor_entries
  set phone = substr(phone, 5)
  where phone ~ '^\+56 \d \d{4} \d{4}$';

update public.directory_groups
  set phone = substr(phone, 5)
  where phone ~ '^\+56 \d \d{4} \d{4}$';

update public.directory_contacts
  set phone = substr(phone, 5)
  where phone ~ '^\+56 \d \d{4} \d{4}$';
