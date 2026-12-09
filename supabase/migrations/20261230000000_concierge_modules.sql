-- * La caseta ve el muro y las solicitudes solo si la administración lo enciende ("conciergeWall" y
-- * "conciergeMaintenance"): son espacios de la comunidad donde puede haber comentarios sobre el propio personal.

-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any (
    '{communityCommitteeEdits,committeeVehicles,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeCommitteeManage,conciergeWall,conciergeMaintenance}'::text[]
  ) then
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

  -- * Los correos de avisos afectan a todos: los decide la administración, no el comité.
  if p_key = 'emailNotices' and not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración enciende o apaga los avisos por correo.' using errcode = '42501';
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

-- * Muro: a todos (salvo quien publica, quien silenció el muro y la caseta si no ve el muro).
create or replace function public.notify_wall_post() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_booth boolean;
begin
  if new.published_at is null or not new.notify or (tg_op = 'UPDATE' and old.published_at is not null) then
    return null;
  end if;
  select 'conciergeWall' = any (cs.enabled_toggles) into v_booth
  from public.community_settings cs where cs.community_id = new.community_id;
  perform public.notify_people(
    new.community_id,
    array(
      select id from public.people
      where community_id = new.community_id and active and id is distinct from new.author_id
        and (role <> 'concierge' or coalesce(v_booth, false))
        and not exists (
          select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.wall
        )
    ),
    'wall-post',
    jsonb_build_object('postId', new.id, 'title', new.title, 'authorName', new.author_name)
  );
  return null;
end;
$$;
