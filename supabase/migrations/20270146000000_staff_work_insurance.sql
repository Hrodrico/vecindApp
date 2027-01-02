/**
 * * Mutual del personal de la caseta (Ley 16.744), para la ficha que usa la administración: es del condominio, no de
 * * cada conserje. Opcional: sin ella, la ficha sale sin esos datos.
 */
alter table public.community_settings
  add column work_insurance_name text
    constraint community_settings_work_insurance_name_check check (length(trim(work_insurance_name)) between 1 and 80),
  add column work_insurance_emergency text
    constraint community_settings_work_insurance_emergency_check
    check (length(trim(work_insurance_emergency)) between 1 and 30),
  add column work_insurance_phone text
    constraint community_settings_work_insurance_phone_check check (length(trim(work_insurance_phone)) between 1 and 30);

grant update (work_insurance_name, work_insurance_emergency, work_insurance_phone) on public.community_settings
  to authenticated;
