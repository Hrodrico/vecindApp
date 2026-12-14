/**
 * * Avisos al celular (notificaciones push, aunque la app esté cerrada): encomiendas, mascotas perdidas y la llegada
 * * de una visita frecuente. La campana no cambia: cada aviso es una copia, sin detalle, de una notificación.
 * * Al crear la notificación, la base llama a la app (pg_net), que arma el texto y lo envía: así salen también los
 * * recordatorios de pg_cron, que ninguna persona dispara.
 * ! La dirección de la app y la clave compartida van en Vault (push_url y push_secret), nunca en una migración. Sin
 * ! ellas no se envía nada y la campana sigue igual.
 */
create extension if not exists pg_net with schema extensions;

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
    'frequent-arrived'
  )
);

-- * Llegó una visita frecuente: entra sin anunciarse, así que los titulares de la casa se enteran por aquí.
create function public.notify_frequent_arrived() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.notify_people(
    new.community_id,
    array(
      select p.id from public.unit_members um
      join public.people p on p.id = um.person_id
      where um.unit_id = new.unit_id and um.relation in ('owner', 'owner_spouse', 'tenant') and p.active
    ),
    'frequent-arrived',
    jsonb_build_object(
      'visitorName', btrim(new.first_name || ' ' || coalesce(new.last_name, '')),
      'unitLabel', (select label from public.units where id = new.unit_id)
    )
  );
  return null;
end;
$$;

create trigger notify_frequent_arrived after insert on public.visitor_entries
  for each row when (new.frequent_visitor_id is not null)
  execute function public.notify_frequent_arrived();

-- * Dispositivos donde cada persona activó los avisos. El endpoint identifica al dispositivo: si otra persona los
-- * activa en el mismo, pasa a ser suyo y la anterior deja de recibirlos ahí.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);

create index push_subscriptions_person_idx on public.push_subscriptions (person_id, created_at desc);

alter table public.push_subscriptions enable row level security;

create policy "cada persona ve sus dispositivos" on public.push_subscriptions
  for select to authenticated
  using (person_id = (select public.current_person_id()));

-- * Se escriben solo con las funciones; las claves del dispositivo no se leen por la API.
revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, person_id, created_at) on public.push_subscriptions to authenticated;

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
  saved uuid;
begin
  if me is null then
    raise exception 'Sin sesión para activar los avisos.' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (community_id, person_id, endpoint, p256dh, auth)
  values (public.current_community_id(), me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set community_id = excluded.community_id, person_id = excluded.person_id, p256dh = excluded.p256dh,
        auth = excluded.auth, created_at = now()
  returning id into saved;
  -- * Tope de 10 dispositivos por persona: quedan los más recientes.
  delete from public.push_subscriptions
  where id in (
    select id from public.push_subscriptions
    where person_id = me and id <> saved
    order by created_at desc offset 9
  );
  return saved;
end;
$$;

create function public.delete_push_subscription(p_id uuid) returns void
language sql security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where id = p_id and person_id = public.current_person_id();
$$;

revoke execute on function public.save_push_subscription, public.delete_push_subscription from public, anon;
grant execute on function public.save_push_subscription, public.delete_push_subscription to authenticated;

-- * Los que llegan al celular. La app repite la lista en pushText() (lib/push.ts).
create function public.is_push_kind(p_kind text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_kind like 'parcel-%' or p_kind in ('pet-lost', 'pet-found', 'frequent-arrived');
$$;

-- * Una llamada por sentencia, con todas sus notificaciones (una mascota perdida avisa a todo el condominio).
create function public.dispatch_push() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  ids uuid[];
  v_url text;
  v_secret text;
begin
  select array_agg(n.id) into ids
  from created n
  join public.community_settings s on s.community_id = n.community_id and 'pushNotices' = any (s.enabled_toggles)
  where public.is_push_kind(n.kind)
    and exists (select 1 from public.push_subscriptions d where d.person_id = n.person_id);
  if ids is null then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('ids', ids),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 10000
  );
  return null;
exception when others then
  -- ! Un aviso que no sale nunca impide registrar la encomienda o la visita.
  raise warning 'No se pudo enviar el aviso al celular: %', sqlerrm;
  return null;
end;
$$;

create trigger dispatch_push after insert on public.notifications
  referencing new table as created
  for each statement execute function public.dispatch_push();

/**
 * * A qué dispositivos va cada notificación. Entrega el tipo y lo mínimo para el texto, sin nombres ni detalle.
 * * Solo las recientes y sin leer: si la llamada llega tarde, un aviso viejo ya no sirve.
 */
create function public.push_deliveries(p_ids uuid[])
returns table (
  notification_id uuid, kind text, letter boolean, named boolean, booth_term text, endpoint text, p256dh text, auth text
)
language sql stable security definer
set search_path = ''
as $$
  select n.id, n.kind, coalesce((n.data ->> 'letter')::boolean, false), n.data ->> 'recipientName' is not null,
    s.booth_term::text, d.endpoint, d.p256dh, d.auth
  from public.notifications n
  join public.people p on p.id = n.person_id and p.active
  join public.community_settings s on s.community_id = n.community_id and 'pushNotices' = any (s.enabled_toggles)
  join public.push_subscriptions d on d.person_id = n.person_id
  where n.id = any (p_ids) and public.is_push_kind(n.kind) and n.read_at is null
    and n.created_at > now() - interval '1 hour';
$$;

-- * Dispositivos que ya no existen (se desinstaló la app o se quitó el permiso).
create function public.forget_push_subscriptions(p_endpoints text[]) returns integer
language sql security definer
set search_path = ''
as $$
  with gone as (delete from public.push_subscriptions where endpoint = any (p_endpoints) returning 1)
  select count(*)::integer from gone;
$$;

-- ! Solo la app con la clave secreta, en la ruta que llama la base.
revoke execute on function public.notify_frequent_arrived, public.is_push_kind, public.dispatch_push,
  public.push_deliveries, public.forget_push_subscriptions from public, anon, authenticated;
grant execute on function public.push_deliveries, public.forget_push_subscriptions to service_role;

-- * Suma pushNotices a las que parten apagadas y solo enciende el super administrador.
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any (
    '{communityCommitteeEdits,committeeVehicles,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeCommitteeManage,conciergeWall,conciergeMaintenance,pushNotices}'::text[]
  ) then
    -- * El ingreso y los avisos al celular dependen del dominio y de sus claves: los decide quien mantiene la app.
    if p_key in ('loginPasskey', 'loginTotp', 'pushNotices') and not public.has_any_role('{superadmin}') then
      raise exception 'Solo el super administrador enciende o apaga esta opción.' using errcode = '42501';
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
