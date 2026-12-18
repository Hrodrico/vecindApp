-- * Endurecimiento de la base tras la revisión de seguridad (2026-12-17). Cierra caminos que la app no usa
-- * pero que la API de Supabase deja abiertos a una sesión con la clave pública: un permiso sobre toda la
-- * tabla más una política que solo revisa el perfil.

-- ---------------------------------------------------------------------------------------------------------
-- * 1. Configuración: la administración edita solo lo que la app le ofrece. Los interruptores (incluido el
-- * ingreso seguro, que es del super administrador) se cambian solo con set_toggle_enabled() y
-- * set_plan_toggle(), que revisan quién puede cada uno; el resto, con sus funciones.
-- ---------------------------------------------------------------------------------------------------------
revoke update on public.community_settings from authenticated;
grant update (
  reservation_retention_months,
  visitor_retention_months,
  frequent_visitor_retention_months,
  audit_retention_months,
  inactive_person_retention_months,
  maintenance_photo_retention_months,
  notification_retention_months,
  pet_retention_months,
  parcel_retention_months,
  announcement_retention_months,
  logbook_retention_months,
  frequent_visitors_per_unit,
  privacy_controller_name,
  privacy_contact_email,
  parcel_reminder_days,
  parcel_admin_alert_days,
  booth_term
) on public.community_settings to authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- * 2. update_my_contact() era de antes de Mi Perfil: no exigía la sesión verificada (app de códigos) ni
-- * validaba el celular. La app usa update_own_phone().
-- ---------------------------------------------------------------------------------------------------------
drop function public.update_my_contact(text);

-- ---------------------------------------------------------------------------------------------------------
-- * 3. El vínculo con la cuenta de ingreso (auth_user_id) lo escribe solo el sistema: el trigger de
-- * auth.users (link_person_to_auth_user(), al crear la cuenta o al ingresar), por eso con profundidad de
-- * trigger mayor que 1. Con sesión y directo, nadie lo cambia: si no, la administración podría apuntar su
-- * cuenta a la persona de otro, y la auditoría no registra este campo.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.guard_people_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  staff constant public.app_role[] := '{concierge,admin,superadmin}';
begin
  if (select auth.uid()) is not null and pg_trigger_depth() = 1
    and ((tg_op = 'INSERT' and new.auth_user_id is not null)
      or (tg_op = 'UPDATE' and new.auth_user_id is distinct from old.auth_user_id))
  then
    raise exception 'El vínculo con la cuenta de ingreso no se cambia a mano.' using errcode = '42501';
  end if;

  -- * Si cambia el correo, la cuenta del correo anterior deja de entrar: el nuevo crea la suya al ingresar.
  if tg_op = 'UPDATE' and new.email is distinct from old.email then
    new.auth_user_id := null;
  end if;

  -- * Sin sesión (SQL Editor, seed, migraciones, vínculo de la cuenta al crearla): sin restricciones.
  if (select auth.uid()) is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  actor := public.current_person_id();

  -- * Cuentas de personal: solo las toca el super administrador (crear, editar, dar de baja o borrar).
  if not public.has_any_role('{superadmin}')
    and ((tg_op <> 'INSERT' and old.role = any (staff)) or (tg_op <> 'DELETE' and new.role = any (staff)))
  then
    raise exception 'Solo el super administrador maneja cuentas de personal.' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.id = actor and (new.role <> old.role or not new.active) then
    raise exception 'No puedes cambiar tu propio perfil ni darte de baja.' using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- * 4. Viviendas del personal: como sus cuentas, solo las toca el super administrador. La administración
-- * no le quita la vivienda al super administrador ni le da una a la conserjería o a sí misma.
-- ---------------------------------------------------------------------------------------------------------
create function public.guard_unit_members_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.has_any_role('{superadmin}') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if exists (
    select 1 from public.people p
    where p.role in ('concierge', 'admin', 'superadmin')
      and p.id in (
        case when tg_op <> 'INSERT' then old.person_id end,
        case when tg_op <> 'DELETE' then new.person_id end
      )
  ) then
    raise exception 'Solo el super administrador maneja las viviendas del personal.' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger guard_unit_members_staff
  before insert or update or delete on public.unit_members
  for each row execute function public.guard_unit_members_staff();

-- ---------------------------------------------------------------------------------------------------------
-- * 5. Fotos de mantención y de mascotas: el archivo se ve si se ve su registro (la solicitud o la mascota,
-- * con su RLS), como ya pasa con encomiendas, avisos y el libro. Antes bastaba ser de la comunidad.
-- * Quien lo subió y la gestión lo siguen viendo para poder borrarlo.
-- ---------------------------------------------------------------------------------------------------------
drop policy "miembros ven las fotos de mantención" on storage.objects;
create policy "quien ve la solicitud ve sus fotos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'maintenance'
    and exists (
      select 1 from public.maintenance_requests r
      where r.id::text = (storage.foldername(objects.name))[2]
    )
  );
create policy "quien subió o la gestión ven las fotos de mantención que borran" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'maintenance'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (owner_id = (select auth.uid())::text or (select public.can_manage_maintenance()))
  );

drop policy "miembros suben fotos de mantención" on storage.objects;
create policy "suben fotos a una solicitud que ven" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'maintenance'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and exists (
      select 1 from public.maintenance_requests r
      where r.id::text = (storage.foldername(objects.name))[2]
    )
  );

drop policy "miembros ven las fotos de mascotas" on storage.objects;
create policy "quien ve la mascota ve sus fotos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pets'
    and exists (
      select 1 from public.pets p
      where p.id::text = (storage.foldername(objects.name))[2]
    )
  );
create policy "quien subió o la administración ven las fotos de mascotas que borran" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pets'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (owner_id = (select auth.uid())::text or (select public.has_any_role('{admin,superadmin}')))
  );

drop policy "miembros suben fotos de mascotas" on storage.objects;
create policy "suben fotos a una mascota que ven" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pets'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and exists (
      select 1 from public.pets p
      where p.id::text = (storage.foldername(objects.name))[2]
    )
  );

-- * 11. La política anterior comparaba con storage.foldername(p.name): el nombre de la mascota, no la ruta
-- * del archivo, así que los titulares no podían borrar las fotos que subió otra persona de la casa.
drop policy "titulares y administración borran fotos de mascotas" on storage.objects;
create policy "titulares y administración borran fotos de mascotas" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'pets'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (
      owner_id = (select auth.uid())::text
      or (select public.has_any_role('{admin,superadmin}'))
      or exists (
        select 1 from public.pets p
        where p.id::text = (storage.foldername(objects.name))[2] and public.is_unit_holder(p.unit_id)
      )
    )
  );

-- ---------------------------------------------------------------------------------------------------------
-- * 9. PIN del conserje de turno: se bloquea la fila del conserje antes de leer su PIN, así los intentos
-- * al mismo tiempo se atienden de a uno: ninguno se salta el bloqueo ni lo borra al fallar.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.start_concierge_shift(p_concierge_id uuid, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  c public.concierges;
  pin public.concierge_pins;
begin
  perform public.assert_concierge_booth();
  select * into c from public.concierges
  where id = p_concierge_id and community_id = v_community and status in ('approved', 'pending')
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Ese conserje ya no está en la lista.');
  end if;
  if not public.valid_concierge_pin(p_pin, v_community) then
    return jsonb_build_object('ok', false, 'message', 'El PIN no tiene el largo correcto.');
  end if;

  select * into pin from public.concierge_pins where concierge_id = c.id;
  if not found then
    -- * Primera vez (o tras "Restablecer PIN"): el PIN que escribe queda como el suyo.
    insert into public.concierge_pins (concierge_id, pin_hash)
    values (c.id, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)));
  elsif pin.locked_until > now() then
    return jsonb_build_object(
      'ok', false,
      'message', 'PIN bloqueado por intentos fallidos. Espera unos minutos o pide que lo restablezcan.'
    );
  elsif extensions.crypt(p_pin, pin.pin_hash) <> pin.pin_hash then
    update public.concierge_pins
    set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
        locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' end
    where concierge_id = c.id;
    return jsonb_build_object('ok', false, 'message', 'PIN incorrecto.');
  else
    update public.concierge_pins set failed_attempts = 0, locked_until = null where concierge_id = c.id;
  end if;

  return jsonb_build_object('ok', true, 'shiftId', public.open_concierge_shift(c.id), 'name', public.concierge_name(c));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- * 10. La ruta de cada archivo queda atada a su registro: <comunidad>/<id del registro>/<archivo>. Sin
-- * esto, un vecino podía registrar como suya la ruta de una foto ajena y el borrado mensual (con la clave
-- * secreta) la borraría.
-- ---------------------------------------------------------------------------------------------------------
create function public.storage_path_ok(p_path text, p_community text, p_parent uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
    and split_part(p_path, '/', 1) = p_community
    and split_part(p_path, '/', 2) = p_parent::text
    and split_part(p_path, '/', 3) ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$'
    and split_part(p_path, '/', 4) = '';
$$;

alter table public.maintenance_photos add constraint maintenance_photos_paths_check check (
  public.storage_path_ok(storage_path, community_id, request_id)
  and (thumb_path is null or public.storage_path_ok(thumb_path, community_id, request_id))
);
alter table public.wall_photos add constraint wall_photos_paths_check check (
  public.storage_path_ok(storage_path, community_id, post_id)
  and (thumb_path is null or public.storage_path_ok(thumb_path, community_id, post_id))
);
alter table public.pet_photos add constraint pet_photos_paths_check check (
  public.storage_path_ok(storage_path, community_id, pet_id)
  and (thumb_path is null or public.storage_path_ok(thumb_path, community_id, pet_id))
);
alter table public.announcement_photos add constraint announcement_photos_paths_check check (
  public.storage_path_ok(storage_path, community_id, announcement_id)
  and (thumb_path is null or public.storage_path_ok(thumb_path, community_id, announcement_id))
);
alter table public.logbook_photos add constraint logbook_photos_paths_check check (
  public.storage_path_ok(storage_path, community_id, entry_id)
  and (thumb_path is null or public.storage_path_ok(thumb_path, community_id, entry_id))
);
alter table public.parcels add constraint parcels_photo_paths_check check (
  (photo_path is null or public.storage_path_ok(photo_path, community_id, id))
  and (photo_thumb_path is null or public.storage_path_ok(photo_thumb_path, community_id, id))
);
alter table public.announcements add constraint announcements_document_path_check check (
  document_path is null or public.storage_path_ok(document_path, community_id, id)
);
