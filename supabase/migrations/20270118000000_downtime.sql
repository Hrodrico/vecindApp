/**
 * * Modo mantención de la app: mientras dura, solo entra el super administrador. Se programa con aviso previo o se
 * * enciende al instante. Cada fila es una mantención: programada (`starts_at` futuro), en curso
 * * (`starts_at` pasado y `ends_at` futuro o null) o terminada. `ends_at` null: encendida a mano, hasta apagarla.
 * * Se escribe y se lee solo con funciones: la ven todos, también sin sesión (la página de mantención), salvo la clave
 * * del enlace de acceso, que solo ve el super administrador.
 * ! La app la revisa en getSession(); la base no bloquea las consultas durante la mantención.
 */
create table public.downtimes (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz,
  -- * Días antes en que aparece el aviso fijo a la comunidad (0: encendida a mano, sin aviso).
  notice_days smallint not null default 0 check (notice_days in (0, 1, 2, 3, 7)),
  -- * Con formato (viñetas, negrita), como los avisos: ej: una lista de los módulos que se mejoran.
  reason text check (reason is null or length(btrim(reason)) between 1 and 500),
  -- * Cuándo salió el aviso al celular del día anterior (una sola vez).
  reminded_at timestamptz,
  -- * Clave del enlace con que el super administrador inicia sesión durante la mantención (/ingresar/mantencion).
  access_key text not null default replace(gen_random_uuid()::text, '-', ''),
  check (ends_at is null or ends_at >= starts_at),
  check (ends_at is null or ends_at - starts_at <= interval '24 hours' or notice_days = 0)
);

create index downtimes_community_idx on public.downtimes (community_id, starts_at desc);

do $$
begin
  execute
    'alter table public.downtimes
       add column created_at timestamptz not null default now(),
       add column created_by uuid,
       add column updated_at timestamptz not null default now(),
       add column updated_by uuid';
  execute
    'create trigger downtimes_audit_fields before insert or update on public.downtimes
       for each row execute function public.set_audit_fields()';
  execute
    'create trigger downtimes_audit_log after insert or update or delete on public.downtimes
       for each row execute function public.write_audit_log()';
end;
$$;

alter table public.downtimes enable row level security;

create policy "el super administrador ve las mantenciones" on public.downtimes
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{superadmin}')));

-- * RLS no oculta columnas: el resto la lee con public_downtime(), sin la clave.
revoke all on public.downtimes from anon, authenticated;
grant select on public.downtimes to authenticated;

-- * La que importa: la en curso o, si no hay, la próxima programada. Una sola a la vez (lo cuidan las funciones).
create function public.current_downtime(p_community text) returns public.downtimes
language sql stable security definer
set search_path = ''
as $$
  select * from public.downtimes
  where community_id = p_community and (ends_at is null or ends_at > now())
  order by starts_at
  limit 1;
$$;

/**
 * * La en curso o la próxima, sin la clave: para el aviso, la sesión y la página de mantención, que se ve sin sesión
 * * (quien no inició sesión llega a ella desde el ingreso). Solo lo que ya se muestra a todos.
 */
create function public.public_downtime(p_community text)
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, notice_days smallint, reason text)
language sql stable security definer
set search_path = ''
as $$
  select d.id, d.starts_at, d.ends_at, d.notice_days, d.reason from public.current_downtime(p_community) d
  where d.id is not null;
$$;

-- * ¿Sirve esta clave? Solo la de la mantención en curso o programada.
create function public.downtime_key_valid(p_community text, p_key text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((public.current_downtime(p_community)).access_key = p_key, false);
$$;

create function public.require_superadmin() returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{superadmin}') then
    raise exception 'Solo el super administrador maneja el modo mantención.' using errcode = '42501';
  end if;
end;
$$;

-- * Todos los que usan la app, salvo el super administrador (es quien la programa y quien entra igual).
create function public.downtime_recipients(p_community text) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(id), '{}') from public.people
  where community_id = p_community and active and role <> 'superadmin';
$$;

create function public.schedule_downtime(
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
  perform public.notify_people(
    v_community,
    public.downtime_recipients(v_community),
    'downtime-scheduled',
    jsonb_build_object('downtimeId', v_id, 'startsAt', p_starts_at, 'endsAt', p_ends_at, 'reason', v_reason)
  );
  return v_id;
end;
$$;

/**
 * * Encender ahora: adelanta la programada (con su término) o crea una sin término, hasta apagarla. Nadie recibe un
 * * aviso: no podrían abrir la app.
 */
create function public.start_downtime(p_reason text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_current public.downtimes := public.current_downtime(v_community);
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_id uuid;
begin
  perform public.require_superadmin();
  if v_current.id is not null and v_current.starts_at <= now() then
    raise exception 'El modo mantención ya está encendido.' using errcode = '23505';
  end if;
  if v_current.id is not null then
    update public.downtimes
    set starts_at = now(), reason = coalesce(v_reason, reason),
      -- * Conserva su término si cae dentro de las próximas 24 horas; si no, queda sin término, hasta apagarla.
      ends_at = case when ends_at - now() between interval '1 minute' and interval '24 hours' then ends_at end
    where id = v_current.id
    returning id into v_id;
    return v_id;
  end if;
  insert into public.downtimes (community_id, starts_at, ends_at, notice_days, reason)
  values (v_community, now(), null, 0, v_reason)
  returning id into v_id;
  return v_id;
end;
$$;

-- * Apagar la en curso: termina ahora y queda en el historial (y la auditoría).
create function public.end_downtime() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_current public.downtimes := public.current_downtime(public.current_community_id());
begin
  perform public.require_superadmin();
  if v_current.id is null or v_current.starts_at > now() then
    raise exception 'El modo mantención no está encendido.' using errcode = 'P0002';
  end if;
  update public.downtimes set ends_at = now() where id = v_current.id;
end;
$$;

-- * Cancelar la programada que aún no empieza: se borra con sus avisos de la campana.
create function public.cancel_downtime() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_current public.downtimes := public.current_downtime(public.current_community_id());
begin
  perform public.require_superadmin();
  if v_current.id is null or v_current.starts_at <= now() then
    raise exception 'No hay una mantención programada por cancelar.' using errcode = 'P0002';
  end if;
  delete from public.notifications
  where community_id = v_current.community_id
    and kind in ('downtime-scheduled', 'downtime-reminder')
    and data ->> 'downtimeId' = v_current.id::text;
  delete from public.downtimes where id = v_current.id;
end;
$$;

/**
 * * El día antes, al celular (y a la campana): una vez por mantención, entre las 9:00 y las 21:00 de la zona del
 * * condominio para no despertar a nadie. Si se programó para el mismo día, sale en la próxima hora de ese tramo.
 */
create function public.remind_downtimes() returns integer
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
    perform public.notify_people(
      d.community_id,
      public.downtime_recipients(d.community_id),
      'downtime-reminder',
      jsonb_build_object('downtimeId', d.id, 'startsAt', d.starts_at, 'endsAt', d.ends_at, 'reason', d.reason)
    );
    update public.downtimes set reminded_at = now() where id = d.id;
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;

select cron.schedule('remind-downtimes', '5 * * * *', $$select public.remind_downtimes()$$);

revoke execute on function public.current_downtime, public.require_superadmin, public.downtime_recipients,
  public.remind_downtimes from public, anon, authenticated;
grant execute on function public.public_downtime, public.downtime_key_valid to anon, authenticated;
revoke execute on function public.schedule_downtime, public.start_downtime, public.end_downtime,
  public.cancel_downtime from public, anon;
grant execute on function public.schedule_downtime, public.start_downtime, public.end_downtime,
  public.cancel_downtime to authenticated;

-- * ---------- Notificaciones ----------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
  kind in (
    'maintenance-status',
    'maintenance-reply',
    'maintenance-urgent',
    'frequent-requested',
    'frequent-plate-requested',
    'frequent-removed',
    'frequent-plate-removed',
    'frequent-reviewed',
    'reservation-cancelled',
    'secure-login-reset',
    'contact-change',
    'wall-post',
    'cloud-usage',
    'concierge-pending',
    'pet-lost',
    'pet-found',
    'parcel-arrived',
    'parcel-reminder',
    'parcel-picked-up',
    'parcel-closed',
    'parcel-not-mine',
    'parcel-refused',
    'parcel-unclaimed',
    'frequent-arrived',
    'pass-arrived',
    'contractor-authorized',
    'work-permit-requested',
    'work-permit-granted',
    'work-permit-extended',
    'work-permit-cancelled',
    'committee-responsible',
    'announcement',
    'announcement-alert',
    'logbook-complaint',
    'downtime-scheduled',
    'downtime-reminder'
  )
);

-- * El recordatorio del día antes llega también al celular. La app repite la lista en pushText() (lib/push.ts).
create or replace function public.is_push_kind(p_kind text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_kind like 'parcel-%'
    or p_kind in ('pet-lost', 'pet-found', 'frequent-arrived', 'pass-arrived', 'announcement-alert', 'downtime-reminder');
$$;
