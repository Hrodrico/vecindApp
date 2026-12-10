/**
 * * Casa exterior: la que da a la calle. Sus mascotas pueden andar afuera; las de las interiores andan
 * * dentro del condominio, y el censo las filtra para que la caseta reconozca una suelta adentro.
 * * La marca la administración en Administración → Vecinos (política "administración gestiona viviendas").
 */
alter table public.units add column exterior boolean not null default false;

comment on column public.units.exterior is 'Da a la calle (casa exterior); false = interior, da al pasaje del condominio.';
