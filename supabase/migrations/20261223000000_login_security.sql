/**
 * * Ingreso seguro, dos secciones que parten apagadas y solo enciende el super administrador:
 * * - Passkey (`loginPasskey`): entrar con huella o Face ID, sin el código del correo.
 * * - App de códigos (`loginTotp`): segundo factor opcional después del código del correo.
 * ! Quien activó la app de códigos y entró solo con el código del correo (aal1) no es nadie para la base
 * ! hasta ingresar el de la app: los helpers de sesión devuelven null o false. Así, una sesión robada con
 * ! el correo no lee datos aunque llame a la API directo. La passkey basta sola (resiste el phishing).
 */

-- * ¿La sesión cumple lo que exige su cuenta? Sí, salvo app de códigos activa sin verificar.
create function public.session_verified() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select
    coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    or exists (
      select 1 from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]'::jsonb)) m
      where m ->> 'method' = 'passkey'
    )
    or not exists (
      select 1
      from auth.mfa_factors f
      join public.people p on p.auth_user_id = f.user_id and p.active
      join public.community_settings s on s.community_id = p.community_id
      where f.user_id = (select auth.uid())
        and f.factor_type = 'totp'
        and f.status = 'verified'
        and 'loginTotp' = any (s.enabled_toggles)
    );
$$;

revoke execute on function public.session_verified from public, anon;
grant execute on function public.session_verified to authenticated;

-- * Los helpers de sesión, ahora con la sesión verificada (todas las políticas pasan por ellos).
create or replace function public.current_person_id() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select id from public.people
  where auth_user_id = (select auth.uid()) and active and public.session_verified();
$$;

create or replace function public.current_community_id() returns text
language sql stable security definer
set search_path = ''
as $$
  select community_id from public.people
  where auth_user_id = (select auth.uid()) and active and public.session_verified();
$$;

create or replace function public.has_any_role(roles public.app_role[]) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (
      select role = any (roles) from public.people
      where auth_user_id = (select auth.uid()) and active and public.session_verified()
    ),
    false
  );
$$;

create or replace function public.is_unit_member(p_unit_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.session_verified() and exists (
    select 1
    from public.unit_members um
    join public.people p on p.id = um.person_id
    where um.unit_id = p_unit_id and p.auth_user_id = (select auth.uid()) and p.active
  );
$$;

create or replace function public.is_unit_holder(p_unit_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.session_verified() and exists (
    select 1
    from public.unit_members um
    join public.people p on p.id = um.person_id
    where um.unit_id = p_unit_id
      and um.relation in ('owner', 'owner_spouse', 'tenant')
      and p.auth_user_id = (select auth.uid())
      and p.active
  );
$$;

drop policy "cada uno se ve y el personal ve a todos" on public.people;
create policy "cada uno se ve y el personal ve a todos" on public.people
  for select to authenticated
  using (
    (auth_user_id = (select auth.uid()) and (select public.session_verified()))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{concierge,admin,superadmin}')))
  );

-- * La pantalla de ingreso (sin sesión) solo necesita saber si ofrece la passkey.
create function public.login_passkey_enabled(p_community_id text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select 'loginPasskey' = any (enabled_toggles) from public.community_settings where community_id = p_community_id),
    false
  );
$$;

revoke execute on function public.login_passkey_enabled from public;
grant execute on function public.login_passkey_enabled to anon, authenticated;

-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any ('{communityCommitteeEdits,committeeVehicles,contactChangeConcierge,loginPasskey,loginTotp}'::text[]) then
    -- * El ingreso depende del dominio y del panel de Supabase: lo decide quien mantiene la app.
    if p_key in ('loginPasskey', 'loginTotp') and not public.has_any_role('{superadmin}') then
      raise exception 'Solo el super administrador enciende o apaga el ingreso seguro.' using errcode = '42501';
    end if;
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'Solo la administración enciende o apaga esta opción.' using errcode = '42501';
    end if;
    update public.community_settings
    set enabled_toggles = case
      when not p_enabled then array_remove(enabled_toggles, p_key)
      when p_key = any (enabled_toggles) then enabled_toggles
      else array_append(enabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
    return;
  end if;

  if not public.has_any_role('{committee,admin,superadmin}') then
    raise exception 'Sin permiso para encender o apagar módulos.' using errcode = '42501';
  end if;
  update public.community_settings
  set disabled_toggles = case
    when p_enabled then array_remove(disabled_toggles, p_key)
    when p_key = any (disabled_toggles) then disabled_toggles
    else array_append(disabled_toggles, p_key)
  end
  where community_id = public.current_community_id();
end;
$$;

-- * ¿Puede quien llama restablecer el ingreso de esa persona? La administración, a los vecinos; el super
-- * administrador, a todos. Nadie a sí mismo (lo hace en Mi Perfil).
create function public.can_reset_secure_login(p_person public.people) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_person.community_id = public.current_community_id()
    and p_person.id is distinct from public.current_person_id()
    and (
      public.has_any_role('{superadmin}')
      or (public.has_any_role('{admin}') and p_person.role in ('resident', 'committee', 'events'))
    );
$$;

revoke execute on function public.can_reset_secure_login from public, anon, authenticated;

-- * Personas con app de códigos o passkey, para mostrar "Restablecer ingreso seguro" solo a quien lo tiene.
create function public.people_with_secure_login()
returns table (person_id uuid, totp boolean, passkeys integer)
language sql stable security definer
set search_path = ''
as $$
  select p.id,
    exists (select 1 from auth.mfa_factors f where f.user_id = p.auth_user_id and f.factor_type = 'totp' and f.status = 'verified'),
    (select count(*)::integer from auth.webauthn_credentials w where w.user_id = p.auth_user_id)
  from public.people p
  where p.auth_user_id is not null and public.can_reset_secure_login(p)
    and (
      exists (select 1 from auth.mfa_factors f where f.user_id = p.auth_user_id and f.factor_type = 'totp' and f.status = 'verified')
      or exists (select 1 from auth.webauthn_credentials w where w.user_id = p.auth_user_id)
    );
$$;

revoke execute on function public.people_with_secure_login from public, anon;
grant execute on function public.people_with_secure_login to authenticated;

/**
 * * Restablece el ingreso de quien perdió el celular: borra su app de códigos y sus passkeys. Vuelve a
 * * entrar con el código del correo y las configura de nuevo. Queda en la auditoría (las tablas de auth
 * * no la tienen) con cuántas se borraron.
 */
create function public.reset_secure_login(p_person_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  target public.people;
  v_totp integer;
  v_passkeys integer;
begin
  select * into target from public.people where id = p_person_id;
  if not found or not public.can_reset_secure_login(target) then
    raise exception 'Sin permiso para restablecer el ingreso de esta persona.' using errcode = '42501';
  end if;

  with deleted as (delete from auth.mfa_factors where user_id = target.auth_user_id and factor_type = 'totp' returning 1)
  select count(*) into v_totp from deleted;
  with deleted as (delete from auth.webauthn_credentials where user_id = target.auth_user_id returning 1)
  select count(*) into v_passkeys from deleted;
  if v_totp + v_passkeys = 0 then
    raise exception 'Esta persona no tiene app de códigos ni passkeys.' using errcode = 'P0002';
  end if;

  insert into public.audit_log (community_id, table_name, record_id, action, actor_person_id, actor_user_id, old_data, new_data)
  values (
    target.community_id,
    'secure_login',
    target.id::text,
    'DELETE',
    public.current_person_id(),
    (select auth.uid()),
    jsonb_build_object('full_name', target.full_name, 'totp', v_totp > 0, 'passkeys', v_passkeys),
    null
  );
end;
$$;

revoke execute on function public.reset_secure_login from public, anon;
grant execute on function public.reset_secure_login to authenticated;

/**
 * * Cuántas personas del condominio usan cada opción, para advertir antes de apagarla: dejarán de
 * * pedirla, pero quedan configuradas y vuelven solas al encenderla. Solo el super administrador (es quien
 * * la apaga); al resto, ceros.
 */
create function public.secure_login_usage() returns table (totp integer, passkeys integer)
language sql stable security definer
set search_path = ''
as $$
  select
    (select count(*)::integer from public.people p
      where p.community_id = public.current_community_id() and p.active and public.has_any_role('{superadmin}')
        and exists (select 1 from auth.mfa_factors f where f.user_id = p.auth_user_id and f.factor_type = 'totp' and f.status = 'verified')),
    (select count(*)::integer from public.people p
      where p.community_id = public.current_community_id() and p.active and public.has_any_role('{superadmin}')
        and exists (select 1 from auth.webauthn_credentials w where w.user_id = p.auth_user_id));
$$;

revoke execute on function public.secure_login_usage from public, anon;
grant execute on function public.secure_login_usage to authenticated;
