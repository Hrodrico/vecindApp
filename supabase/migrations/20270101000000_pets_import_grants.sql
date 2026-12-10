/**
 * ! La carga inicial del censo (`npm run db:pets`) entra con la clave secreta (service_role). Los proyectos de
 * ! Supabase nuevos ya no dan permisos por defecto a ese rol sobre las tablas que se crean después, y el remoto
 * ! respondía 403. Se dan solo los que usa la carga: leer las viviendas y crear mascotas y sus fotos.
 */
grant select on public.units to service_role;
grant select, insert on public.pets to service_role;
grant select, insert on public.pet_photos to service_role;
