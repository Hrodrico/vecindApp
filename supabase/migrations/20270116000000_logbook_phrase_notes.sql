/**
 * * Frases rápidas con un detalle opcional: al tocarla, la caseta llena la actividad y también el detalle (ej: la
 * * ronda con lo que se revisó). El mismo largo que el detalle de un registro del libro.
 */
alter table public.logbook_phrases
  add column notes text not null default '' check (char_length(notes) <= 2000);
