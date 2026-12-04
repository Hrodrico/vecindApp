/**
 * * La cuenta se vincula con su persona también al ingresar, no solo al crearse.
 * ! Antes solo se vinculaba al crear la cuenta. Si después la cuenta quedaba sin persona (ej: la
 * ! administración cambia el correo de una persona a uno que ya tenía cuenta; guard_people_changes corta el
 * ! vínculo a propósito), el código se aceptaba, pero la app no encontraba a la persona y volvía a pedir el
 * ! correo, sin decir por qué.
 * * Es seguro: quien ingresa probó con el código que el correo es suyo.
 */
create or replace function public.link_person_to_auth_user() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- * Una cuenta, una persona: si ya está vinculada, no se toca (auth_user_id es único).
  if exists (select 1 from public.people where auth_user_id = new.id) then
    return new;
  end if;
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

-- * Supabase Auth actualiza last_sign_in_at en cada ingreso (y email_confirmed_at en el primero).
create trigger on_auth_user_signed_in after update of last_sign_in_at, email_confirmed_at on auth.users
  for each row execute function public.link_person_to_auth_user();
