/**
 * * Lo que llega a todos (o a las casas elegidas) también le llega a quien lo publica, para que vea cómo lo reciben:
 * * avisos, muro, mascota perdida o encontrada y mantención programada. Lo que es para una persona o una casa sigue
 * * con notify_people(), que nunca le avisa a quien hace el cambio.
 */
create function public.notify_audience(p_community text, p_people uuid[], p_kind text, p_data jsonb) returns void
language sql security definer
set search_path = ''
as $$
  insert into public.notifications (community_id, person_id, kind, data)
  select p_community, p.id, p_kind, p_data
  from public.people p
  where p.community_id = p_community and p.active and p.id = any (p_people);
$$;
revoke execute on function public.notify_audience from public, anon, authenticated;

-- * Muro: a todos, también a quien publica (salvo quien lo silenció y la caseta si no ve el muro).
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
  perform public.notify_audience(
    new.community_id,
    array(
      select id from public.people
      where community_id = new.community_id and active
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

create or replace function public.publish_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.announcements := public.editable_announcement(p_id);
begin
  if item.published_at is not null then
    return;
  end if;
  if item.author_id is distinct from public.current_person_id() then
    raise exception 'Solo quien lo escribió lo publica.' using errcode = '42501';
  end if;
  update public.announcements set published_at = now() where id = p_id;
  perform public.notify_audience(
    item.community_id,
    array(
      select p.id from public.people p
      where p.community_id = item.community_id
        and p.active
        and (
          item.all_units
          -- * A casas elegidas: ellas y la administración, que sabe lo que publica la caseta.
          or p.role = 'admin'
          -- * Y quien lo publica, para ver cómo les llegó.
          or p.id = item.author_id
          or exists (
            select 1
            from public.unit_members um
            join public.announcement_units au on au.unit_id = um.unit_id
            where um.person_id = p.id and au.announcement_id = item.id
              and public.lives_in_unit(um.relation, um.unit_id)
          )
        )
    ),
    case when item.push then 'announcement-alert' else 'announcement' end,
    jsonb_build_object('announcementId', item.id, 'title', item.title, 'type', item.kind)
  );
end;
$$;

create or replace function public.notify_pet_lost() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.lost_at is null or old.lost_at is not null then
    return null;
  end if;
  perform public.notify_audience(
    new.community_id,
    array(
      select id from public.people
      where community_id = new.community_id and active
        and not public.lives_elsewhere(people.id)
        and not exists (
          select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.pets
        )
    ),
    'pet-lost',
    jsonb_build_object(
      'petId', new.id,
      'name', new.name,
      'species', new.species,
      'unitLabel', (select label from public.units where id = new.unit_id)
    )
  );
  return null;
end;
$$;

create or replace function public.notify_pet_found() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.notifications
  set data = data || jsonb_build_object('resolved', case when new.active then 'found' else 'inactive' end)
  where kind = 'pet-lost' and data ->> 'petId' = new.id::text and not data ? 'resolved';

  if new.active then
    perform public.notify_audience(
      new.community_id,
      array(
        select id from public.people
        where community_id = new.community_id and active
          and not public.lives_elsewhere(people.id)
          and not exists (
            select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.pets
          )
      ),
      'pet-found',
      jsonb_build_object(
        'petId', new.id,
        'name', new.name,
        'species', new.species,
        'unitLabel', (select label from public.units where id = new.unit_id)
      )
    );
  end if;
  return null;
end;
$$;

-- * Mantención programada: el resto de los super administradores sigue sin aviso; quien la programa recibe su copia.
create or replace function public.schedule_downtime(
  p_starts_at timestamptz, p_ends_at timestamptz, p_notice_days integer, p_reason text
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_id uuid;
begin
  perform public.require_superadmin();
  if p_notice_days not in (1, 2, 3, 7) then
    raise exception 'Elige con cuántos días de anticipación se avisa.' using errcode = '22023';
  end if;
  if p_starts_at <= now() then
    raise exception 'La mantención debe empezar más adelante.' using errcode = '22023';
  end if;
  if p_ends_at is null or p_ends_at <= p_starts_at or p_ends_at - p_starts_at > interval '24 hours' then
    raise exception 'La mantención termina después de empezar y dura hasta 24 horas.' using errcode = '22023';
  end if;
  if (public.current_downtime(v_community)).id is not null then
    raise exception 'Ya hay una mantención programada o en curso.' using errcode = '23505';
  end if;
  insert into public.downtimes (community_id, starts_at, ends_at, notice_days, reason)
  values (v_community, p_starts_at, p_ends_at, p_notice_days, v_reason)
  returning id into v_id;
  perform public.notify_audience(
    v_community,
    array_append(public.downtime_recipients(v_community), public.current_person_id()),
    'downtime-scheduled',
    jsonb_build_object('downtimeId', v_id, 'startsAt', p_starts_at, 'endsAt', p_ends_at, 'reason', v_reason)
  );
  return v_id;
end;
$$;

create or replace function public.remind_downtimes() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  d record;
  sent integer := 0;
begin
  for d in
    select dt.*, c.time_zone from public.downtimes dt
    join public.communities c on c.id = dt.community_id
    where dt.reminded_at is null and dt.notice_days > 0 and dt.starts_at > now()
      and (now() at time zone c.time_zone)::date >= (dt.starts_at at time zone c.time_zone)::date - 1
      and extract(hour from now() at time zone c.time_zone) between 9 and 20
  loop
    perform public.notify_audience(
      d.community_id,
      array_append(public.downtime_recipients(d.community_id), d.created_by),
      'downtime-reminder',
      jsonb_build_object('downtimeId', d.id, 'startsAt', d.starts_at, 'endsAt', d.ends_at, 'reason', d.reason)
    );
    update public.downtimes set reminded_at = now() where id = d.id;
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;
