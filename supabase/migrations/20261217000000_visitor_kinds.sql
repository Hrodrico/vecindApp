/**
 * * Tipos nuevos de visita: repartidor (comida, paquetes: Uber Eats, Rappi) y transporte (Uber, taxi,
 * * Cabify: deja o recoge a alguien). Van en su propia migración: Postgres no deja usar un valor nuevo
 * * de un enum en la misma transacción que lo agrega.
 */
alter type public.visitor_kind add value if not exists 'delivery';
alter type public.visitor_kind add value if not exists 'ride';
