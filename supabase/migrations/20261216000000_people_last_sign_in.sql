/**
 * * Sección "Personal" (solo el super administrador): cuándo ingresó por última vez cada persona, para
 * * saber si el personal y el comité ya usan la app. La fecha vive en auth.users, que la app no lee:
 * * esta función entrega solo el id de la persona y la fecha, nunca otros datos de la cuenta.
 */
create function public.people_last_sign_in()
returns table (person_id uuid, last_sign_in_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select p.id, u.last_sign_in_at
  from public.people p
  join auth.users u on u.id = p.auth_user_id
  where p.community_id = public.current_community_id()
    -- ! Cualquier otro perfil recibe una lista vacía.
    and public.has_any_role('{superadmin}');
$$;

revoke execute on function public.people_last_sign_in from public, anon;
grant execute on function public.people_last_sign_in to authenticated;
