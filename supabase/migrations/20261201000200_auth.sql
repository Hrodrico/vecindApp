-- * Acceso solo para correos habilitados (tabla people) y vínculo automático cuenta ↔ persona.

/**
 * * Auth Hook "Before User Created": rechaza crear una cuenta si el correo no está en people (activo).
 * ! Hay que activarlo en el panel: Authentication → Hooks → Before User Created → Postgres →
 * ! public.hook_before_user_created. Con el hook, "Allow new users to sign up" debe quedar encendido:
 * ! el registro lo filtra este hook, no el interruptor.
 */
create function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_email text := lower(event -> 'user' ->> 'email');
begin
  if v_email is null or not exists (select 1 from public.people where email = v_email and active) then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Este correo no está habilitado. Pide a la administración que lo agregue.'
      )
    );
  end if;
  return '{}'::jsonb;
end;
$$;

revoke execute on function public.hook_before_user_created from public, anon, authenticated;
grant execute on function public.hook_before_user_created to supabase_auth_admin;

-- * Al crearse la cuenta, queda vinculada a la persona con ese correo. Vincular Google después
-- * (linkIdentity) agrega una identidad a la misma cuenta, así que el vínculo se mantiene.
create function public.link_person_to_auth_user() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.people
  set auth_user_id = new.id
  where id = (
    select id from public.people
    where email = new.email and auth_user_id is null and active
    order by created_at
    limit 1
  );
  return new;
end;
$$;

revoke execute on function public.link_person_to_auth_user from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.link_person_to_auth_user();
