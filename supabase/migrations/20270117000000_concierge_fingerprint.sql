/**
 * * Huella de cada conserje (Fase 2 del conserje de turno): en vez del PIN, el conserje se identifica con la huella o
 * * el Face ID de su propio celular (una passkey). La caseta muestra un QR que dura 2 minutos; el conserje lo escanea,
 * * pone su huella en su celular y la caseta queda con su turno. El PIN sigue de respaldo.
 * *
 * * - Una huella por conserje (concierge_passkeys): registrar otra reemplaza a la anterior. Solo se guarda la llave
 * *   pública: la huella nunca sale del celular.
 * * - Cada QR es una solicitud (concierge_passkey_requests) de un solo uso, amarrada a la cuenta de la caseta que la
 * *   pidió, con su desafío y un vencimiento de 2 minutos.
 * * - La firma de la huella la verifica el servidor de la app (no se puede en SQL) y recién entonces llama, con la
 * *   clave secreta, a las funciones complete_*, que son solo de service_role: ni la caseta ni el celular pueden
 * *   abrir un turno a nombre de otro llamando a la API.
 * * - Depende del interruptor conciergeFingerprint (parte apagado), que a su vez necesita conciergeShift.
 * *
 * * Además, la cuenta compartida de la caseta deja de entrar con passkey (solo con el código del correo): con una
 * * passkey en el equipo de la caseta entraría cualquiera.
 */

create table public.concierge_passkeys (
  -- * Una por conserje: la nueva reemplaza a la anterior (cambió de celular).
  concierge_id uuid primary key references public.concierges (id) on delete cascade,
  credential_id text not null unique,
  -- * Llave pública COSE en base64url: con ella se verifica la firma. No es un secreto.
  public_key text not null,
  sign_count bigint not null default 0,
  transports text[] not null default '{}',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table public.concierge_passkey_requests (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  concierge_id uuid not null references public.concierges (id) on delete cascade,
  -- * La cuenta de conserjería que mostró el QR: solo ella recibe el turno.
  person_id uuid not null references public.people (id) on delete cascade,
  purpose text not null check (purpose in ('register', 'verify')),
  challenge text not null default rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '='),
  expires_at timestamptz not null default now() + interval '2 minutes',
  completed_at timestamptz,
  shift_id uuid references public.concierge_shifts (id) on delete set null,
  created_at timestamptz not null default now()
);

create index concierge_passkey_requests_person_idx on public.concierge_passkey_requests (person_id);

-- ! Como los PIN: nadie las lee ni escribe desde la API, solo con las funciones de abajo, y sin auditoría.
alter table public.concierge_passkeys enable row level security;
alter table public.concierge_passkey_requests enable row level security;
revoke all on public.concierge_passkeys, public.concierge_passkey_requests from anon, authenticated;

-- * ¿Está encendida la huella? Necesita también el conserje de turno.
create function public.concierge_fingerprint_enabled(p_community text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.concierge_shift_enabled(p_community)
    and coalesce(
      (select 'conciergeFingerprint' = any (enabled_toggles) from public.community_settings where community_id = p_community),
      false
    );
$$;

revoke execute on function public.concierge_fingerprint_enabled from public, anon, authenticated;

-- * La lista de la caseta y la de la gestión dicen además si el conserje tiene huella (cambia el tipo: se recrean).
drop function public.concierge_roster();
create function public.concierge_roster()
returns table (id uuid, name text, pending boolean, has_pin boolean, locked_until timestamptz, has_passkey boolean)
language sql stable security definer
set search_path = ''
as $$
  select c.id, public.concierge_name(c), c.status = 'pending', p.concierge_id is not null,
    case when p.locked_until > now() then p.locked_until end,
    exists (select 1 from public.concierge_passkeys k where k.concierge_id = c.id)
  from public.concierges c
  left join public.concierge_pins p on p.concierge_id = c.id
  where c.community_id = public.current_community_id()
    and c.status in ('approved', 'pending')
    and public.has_any_role('{concierge}')
    and public.concierge_shift_enabled(c.community_id)
  order by c.first_name, c.last_name;
$$;

drop function public.list_concierges();
create function public.list_concierges()
returns table (
  id uuid,
  rut text,
  first_name text,
  last_name text,
  status text,
  has_pin boolean,
  locked_until timestamptz,
  created_at timestamptz,
  has_passkey boolean
)
language sql stable security definer
set search_path = ''
as $$
  select c.id, c.rut, c.first_name, c.last_name, c.status, p.concierge_id is not null,
    case when p.locked_until > now() then p.locked_until end, c.created_at,
    exists (select 1 from public.concierge_passkeys k where k.concierge_id = c.id)
  from public.concierges c
  left join public.concierge_pins p on p.concierge_id = c.id
  where c.community_id = public.current_community_id() and public.can_manage_concierges()
  order by c.first_name, c.last_name;
$$;

revoke execute on function public.concierge_roster, public.list_concierges from public, anon;
grant execute on function public.concierge_roster, public.list_concierges to authenticated;

/**
 * * La caseta pide un QR: para identificarse con la huella (`verify`, el conserje ya la registró) o para registrarla
 * * (`register`, solo quien está de turno en este equipo: se identificó antes con su PIN). Devuelve el id de la
 * * solicitud, que va en el QR, y cuándo vence.
 */
create function public.create_concierge_passkey_request(p_concierge_id uuid, p_purpose text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_person uuid := public.current_person_id();
  r public.concierge_passkey_requests;
begin
  perform public.assert_concierge_booth();
  if p_purpose not in ('register', 'verify') then
    return jsonb_build_object('ok', false, 'message', 'Solicitud no válida.');
  end if;
  if not public.concierge_fingerprint_enabled(v_community) then
    return jsonb_build_object('ok', false, 'message', 'La huella está apagada: usa tu PIN.');
  end if;
  if not exists (
    select 1 from public.concierges
    where id = p_concierge_id and community_id = v_community and status in ('approved', 'pending')
  ) then
    return jsonb_build_object('ok', false, 'message', 'Ese conserje ya no está en la lista.');
  end if;
  if p_purpose = 'register' and public.current_concierge_id() is distinct from p_concierge_id then
    return jsonb_build_object('ok', false, 'message', 'Identifícate con tu PIN antes de registrar tu huella.');
  end if;
  if p_purpose = 'verify' and not exists (select 1 from public.concierge_passkeys where concierge_id = p_concierge_id) then
    return jsonb_build_object('ok', false, 'message', 'Aún no registras tu huella: usa tu PIN.');
  end if;

  -- * Un QR a la vez por equipo, y fuera las solicitudes viejas (duran 2 minutos; se guardan un día).
  delete from public.concierge_passkey_requests
  where (person_id = v_person and completed_at is null) or created_at < now() - interval '1 day';
  insert into public.concierge_passkey_requests (community_id, concierge_id, person_id, purpose)
  values (v_community, p_concierge_id, v_person, p_purpose)
  returning * into r;
  return jsonb_build_object('ok', true, 'id', r.id, 'expiresAt', r.expires_at);
end;
$$;

/**
 * * La caseta pregunta si el conserje ya puso su huella: `pending`, `expired` o `done` (con el turno abierto, si era
 * * para identificarse). Solo la cuenta que pidió el QR.
 */
create function public.concierge_passkey_request_status(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  r public.concierge_passkey_requests;
begin
  select * into r from public.concierge_passkey_requests
  where id = p_id and person_id = public.current_person_id();
  if not found then
    return jsonb_build_object('status', 'expired');
  end if;
  if r.completed_at is not null then
    return jsonb_build_object(
      'status', 'done',
      'purpose', r.purpose,
      'shiftId', r.shift_id,
      'conciergeId', r.concierge_id,
      'name', (select public.concierge_name(c) from public.concierges c where c.id = r.concierge_id)
    );
  end if;
  return jsonb_build_object('status', case when r.expires_at > now() then 'pending' else 'expired' end);
end;
$$;

revoke execute on function public.create_concierge_passkey_request, public.concierge_passkey_request_status
  from public, anon;
grant execute on function public.create_concierge_passkey_request, public.concierge_passkey_request_status
  to authenticated;

/**
 * * Lo que necesita el celular del conserje para la ceremonia (sin sesión: lo pide el servidor con la clave
 * * secreta): para qué es, el desafío, el primer nombre y, para identificarse, su credencial. Nunca el RUT.
 */
create function public.concierge_passkey_request(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  r public.concierge_passkey_requests;
  c public.concierges;
  k public.concierge_passkeys;
begin
  select * into r from public.concierge_passkey_requests where id = p_id;
  if not found then
    return null;
  end if;
  select * into c from public.concierges where id = r.concierge_id;
  select * into k from public.concierge_passkeys where concierge_id = r.concierge_id;
  return jsonb_build_object(
    'purpose', r.purpose,
    'challenge', r.challenge,
    'conciergeId', c.id,
    'firstName', c.first_name,
    'name', public.concierge_name(c),
    'communityId', r.community_id,
    'status', case
      when r.completed_at is not null then 'done'
      when r.expires_at <= now()
        or c.status not in ('approved', 'pending')
        or not public.concierge_fingerprint_enabled(r.community_id) then 'expired'
      else 'pending'
    end,
    'credential', case when k.concierge_id is not null then jsonb_build_object(
      'id', k.credential_id,
      'publicKey', k.public_key,
      'signCount', k.sign_count,
      'transports', to_jsonb(k.transports)
    ) end
  );
end;
$$;

-- * Una solicitud que se puede completar: sin usar, vigente, con el interruptor encendido y el conserje en la lista.
create function public.open_concierge_passkey_request(p_id uuid, p_purpose text)
returns public.concierge_passkey_requests
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.concierge_passkey_requests;
begin
  select * into r from public.concierge_passkey_requests where id = p_id and purpose = p_purpose for update;
  if not found or r.completed_at is not null or r.expires_at <= now() then
    raise exception 'El QR venció o ya se usó. Pide uno nuevo en la caseta.' using errcode = 'P0002';
  end if;
  if not public.concierge_fingerprint_enabled(r.community_id) then
    raise exception 'La huella está apagada: usa tu PIN.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.concierges where id = r.concierge_id and status in ('approved', 'pending')) then
    raise exception 'Ese conserje ya no está en la lista.' using errcode = 'P0002';
  end if;
  return r;
end;
$$;

-- * Registro verificado por el servidor: guarda la llave pública (reemplaza a la anterior).
create function public.complete_concierge_passkey_registration(
  p_id uuid,
  p_credential_id text,
  p_public_key text,
  p_sign_count bigint,
  p_transports text[]
) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.concierge_passkey_requests := public.open_concierge_passkey_request(p_id, 'register');
begin
  insert into public.concierge_passkeys (concierge_id, credential_id, public_key, sign_count, transports)
  values (r.concierge_id, p_credential_id, p_public_key, p_sign_count, coalesce(p_transports, '{}'))
  on conflict (concierge_id) do update
    set credential_id = excluded.credential_id,
        public_key = excluded.public_key,
        sign_count = excluded.sign_count,
        transports = excluded.transports,
        created_at = now(),
        last_used_at = null;
  update public.concierge_passkey_requests set completed_at = now() where id = r.id;
end;
$$;

/**
 * * Huella verificada por el servidor: abre el turno del conserje en el equipo de la caseta que mostró el QR (la
 * * caseta lo recoge con concierge_passkey_request_status()). Revisa que sea su credencial y que el contador avance.
 */
create function public.complete_concierge_passkey_verification(p_id uuid, p_credential_id text, p_sign_count bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.concierge_passkey_requests := public.open_concierge_passkey_request(p_id, 'verify');
  v_shift uuid;
begin
  update public.concierge_passkeys
  set sign_count = greatest(sign_count, p_sign_count), last_used_at = now()
  where concierge_id = r.concierge_id and credential_id = p_credential_id;
  if not found then
    raise exception 'Esa huella no es la registrada para este conserje.' using errcode = '42501';
  end if;
  insert into public.concierge_shifts (community_id, concierge_id, person_id, ends_at)
  values (r.community_id, r.concierge_id, r.person_id, public.next_shift_change(r.community_id))
  returning id into v_shift;
  update public.concierge_passkey_requests set completed_at = now(), shift_id = v_shift where id = r.id;
  return jsonb_build_object('ok', true, 'shiftId', v_shift);
end;
$$;

revoke execute on function public.concierge_passkey_request, public.open_concierge_passkey_request,
  public.complete_concierge_passkey_registration, public.complete_concierge_passkey_verification
  from public, anon, authenticated;
grant execute on function public.concierge_passkey_request, public.complete_concierge_passkey_registration,
  public.complete_concierge_passkey_verification to service_role;

-- * Perdió o cambió el celular: la gestión borra su huella (vuelve al PIN hasta que registre otra).
create function public.remove_concierge_passkey(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_concierges();
  delete from public.concierge_passkeys k
  using public.concierges c
  where k.concierge_id = c.id and c.id = p_id and c.community_id = public.current_community_id();
  if not found then
    raise exception 'Ese conserje ya no tiene huella.' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.remove_concierge_passkey from public, anon;
grant execute on function public.remove_concierge_passkey to authenticated;

/**
 * ! La cuenta de conserjería no entra con passkey: la sesión que entró así no lee nada (la base es la que manda, aunque
 * ! se llame a la API). Se borran las que tenga.
 */
create or replace function public.session_verified() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select
    not (
      exists (
        select 1 from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]'::jsonb)) m
        where m ->> 'method' = 'passkey'
      )
      and exists (
        select 1 from public.people p where p.auth_user_id = (select auth.uid()) and p.role = 'concierge'
      )
    )
    and (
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
      )
    );
$$;

delete from auth.webauthn_credentials w
using public.people p
where p.auth_user_id = w.user_id and p.role = 'concierge';

-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- * Parten apagados: se guardan en enabled_toggles (`optInFeatures` de src/lib/features.ts).
  v_opt_in constant text[] := '{communityCommitteeEdits,committeeVehicles,committeeModules,committeeAnnouncements,committeeLogbook,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeFingerprint,conciergeCommitteeManage,conciergeWall,conciergeMaintenance,pushNotices,intercom}';
  v_admin_only constant text[] := '{emailNotices,parkingWorkPermit,committeeWall,committeeMaintenance,committeePets}';
begin
  -- * El ingreso y los avisos al celular dependen del dominio y de sus claves: los decide quien mantiene la app.
  if p_key in ('loginPasskey', 'loginTotp', 'pushNotices') and not public.has_any_role('{superadmin}') then
    raise exception 'Solo el super administrador enciende o apaga esta opción.' using errcode = '42501';
  end if;
  if p_key = any (v_opt_in || v_admin_only) then
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'Solo la administración enciende o apaga esta opción.' using errcode = '42501';
    end if;
  elsif not (public.has_any_role('{admin,superadmin}') or public.committee_can('committeeModules')) then
    raise exception 'Sin permiso para encender o apagar módulos.' using errcode = '42501';
  end if;
  if p_enabled and p_key = any (public.plan_keys()) and not exists (
    select 1 from public.community_settings
    where community_id = public.current_community_id() and p_key = any (plan_toggles)
  ) then
    raise exception 'Ese módulo no está contratado.' using errcode = '42501';
  end if;

  if p_key = any (v_opt_in) then
    update public.community_settings
    set enabled_toggles = case
      when not p_enabled then array_remove(enabled_toggles, p_key)
      when p_key = any (enabled_toggles) then enabled_toggles
      else array_append(enabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  else
    update public.community_settings
    set disabled_toggles = case
      when p_enabled then array_remove(disabled_toggles, p_key)
      when p_key = any (disabled_toggles) then disabled_toggles
      else array_append(disabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  end if;
end;
$$;
