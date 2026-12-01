-- * Perfil "Encargado de eventos": vecino (con vivienda) que además publica en el muro y maneja sus
-- * etiquetas y el próximo evento. No apaga módulos ni ve datos personales de otros.
-- ! Va en su propia migración: Postgres no deja usar un valor nuevo de un enum en la misma
-- ! transacción en que se agrega, y la migración del muro ya lo usa en sus políticas.
alter type public.app_role add value if not exists 'events' after 'committee';
