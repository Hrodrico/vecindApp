/**
 * * Santa Herminia IV repintó sus estacionamientos: los de personas con discapacidad son el 12 y el 13; el 1 y el 2
 * * pasan a ser para cualquier visita. Es lo mismo que `parking.spots` de su config.ts, que la base valida al reservar.
 * * Solo toca esa comunidad (en otra no hace nada) y no cambia las reservas ya hechas.
 */
update public.parking_spots
set accessible = id in ('12', '13')
where community_id = 'santa-herminia-iv'
  and accessible <> (id in ('12', '13'));
