/**
 * * La auditoría (quién creó, cambió o borró qué, con los datos de antes y después) la ve solo el
 * * super administrador, quien mantiene la app. Tiene datos personales y registra también lo que hace
 * * la administración: que ella misma pueda leerla no aporta y expone de más.
 */
drop policy "administración lee la auditoría" on public.audit_log;

create policy "el super administrador lee la auditoría" on public.audit_log
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{superadmin}')));

/**
 * * Vincular la cuenta al primer ingreso (auth_user_id) no es un cambio que alguien haya hecho:
 * * ensuciaba la auditoría con un "editó" por cada vecino que entra. Se ignora como updated_at.
 */
create or replace function public.write_audit_log() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_ignored constant text[] := '{updated_at,updated_by,auth_user_id}';
begin
  if current_setting('app.skip_audit', true) = 'on' then
    return null;
  end if;
  -- * Un UPDATE que no cambia nada (salvo los campos de auditoría o el vínculo de la cuenta) no se registra.
  if tg_op = 'UPDATE' and (v_old - v_ignored) = (v_new - v_ignored) then
    return null;
  end if;
  insert into public.audit_log (community_id, table_name, record_id, action, actor_person_id, actor_user_id, old_data, new_data)
  values (
    coalesce(v_row ->> 'community_id', case when tg_table_name = 'communities' then v_row ->> 'id' end),
    tg_table_name,
    coalesce(v_row ->> 'id', (v_row ->> 'unit_id') || ':' || (v_row ->> 'person_id'), v_row ->> 'community_id'),
    tg_op,
    public.current_person_id(),
    (select auth.uid()),
    v_old,
    v_new
  );
  return null;
end;
$$;

revoke execute on function public.write_audit_log from public, anon, authenticated;
