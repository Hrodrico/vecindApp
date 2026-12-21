/**
 * * Certificado de residencia en PDF (sección "residenceCertificatePdf" de Solicitudes, parte apagada): el vecino lo
 * * descarga al instante para personas de su vivienda, con folio, vigencia y un código que lo verifica en una página
 * * pública. La administración carga los datos de la empresa y la firma del representante legal: son datos reales,
 * * nunca van en el repo. Cada emisión queda registrada y avisa a la administración en la campana.
 * ! La firma vive en la base (bytea) y no en Storage: así la entrega solo issue_residence_certificate() a quien emite
 * ! uno válido, sin la clave secreta y sin que nadie la descargue suelta por la API.
 */

-- * ---------- Interruptor: parte apagado y lo enciende la administración ----------

create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- * Parten apagados: se guardan en enabled_toggles (`optInFeatures` de src/lib/features.ts).
  v_opt_in constant text[] := '{communityCommitteeEdits,committeeVehicles,committeeModules,committeeAnnouncements,committeeLogbook,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeFingerprint,conciergeCommitteeManage,conciergeWall,conciergeMaintenance,pushNotices,intercom,residenceCertificatePdf}';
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

-- * ---------- Datos del emisor y firma ----------

-- * Una fila por condominio: quién administra, a quién representa y cuánto dura el certificado.
create table public.certificate_settings (
  community_id text primary key references public.communities (id) on delete cascade,
  community_rut text not null default '' check (char_length(community_rut) <= 20),
  address text not null default '' check (char_length(address) <= 200),
  commune text not null default '' check (char_length(commune) <= 80),
  company_name text not null default '' check (char_length(company_name) <= 120),
  company_rut text not null default '' check (char_length(company_rut) <= 20),
  representative_name text not null default '' check (char_length(representative_name) <= 120),
  representative_rut text not null default '' check (char_length(representative_rut) <= 20),
  validity_days integer not null default 20 check (validity_days between 1 and 90),
  -- * El próximo folio: se toma y se suma con la fila bloqueada, así dos emisiones nunca comparten número.
  next_folio integer not null default 1 check (next_folio > 0)
);

-- * Aparte, sin la auditoría de antes y después: guardaría la imagen entera en cada cambio.
create table public.certificate_signatures (
  community_id text primary key references public.communities (id) on delete cascade,
  png bytea not null check (octet_length(png) between 1 and 300000),
  width integer not null check (width > 0),
  height integer not null check (height > 0)
);

-- * Cada certificado emitido: lo que dice, para la administración y para verificarlo.
create table public.residence_certificates (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  folio integer not null check (folio > 0),
  -- * Va en el QR y en el pie del PDF: no se adivina, así nadie verifica certificados ajenos.
  code text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  unit_id uuid references public.units (id) on delete set null,
  unit_label text not null,
  -- * [{ "name": "…", "document": "RUT 12.345.678-5" }]: lo que dice el certificado, aunque la persona cambie.
  people jsonb not null check (jsonb_typeof(people) = 'array' and jsonb_array_length(people) > 0),
  purpose text check (char_length(purpose) <= 200),
  requested_by uuid references public.people (id) on delete set null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (community_id, folio)
);

create index residence_certificates_community_idx on public.residence_certificates (community_id, issued_at desc);

do $$
declare
  t text;
begin
  foreach t in array array['certificate_settings', 'certificate_signatures', 'residence_certificates'] loop
    execute format(
      'alter table public.%I
         add column created_at timestamptz not null default now(),
         add column created_by uuid,
         add column updated_at timestamptz not null default now(),
         add column updated_by uuid',
      t
    );
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_audit_fields()',
      t || '_audit_fields', t
    );
  end loop;
  foreach t in array array['certificate_settings', 'residence_certificates'] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      t || '_audit_log', t
    );
  end loop;
end;
$$;

alter table public.certificate_settings enable row level security;
alter table public.certificate_signatures enable row level security;
alter table public.residence_certificates enable row level security;

-- * Solo la administración los lee; nadie los escribe directo: todo pasa por las funciones.
create policy "la administración ve los datos del certificado" on public.certificate_settings
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

create policy "la administración ve los certificados emitidos" on public.residence_certificates
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

grant select on public.certificate_settings, public.residence_certificates to authenticated;

/** Guarda los datos del emisor (la administración). Crea la fila si falta. */
create function public.save_certificate_settings(
  p_community_rut text,
  p_address text,
  p_commune text,
  p_company_name text,
  p_company_rut text,
  p_representative_name text,
  p_representative_rut text,
  p_validity_days integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración cambia los datos del certificado.' using errcode = '42501';
  end if;
  insert into public.certificate_settings as s (
    community_id, community_rut, address, commune, company_name, company_rut, representative_name,
    representative_rut, validity_days
  )
  values (
    public.current_community_id(), btrim(p_community_rut), btrim(p_address), btrim(p_commune), btrim(p_company_name),
    btrim(p_company_rut), btrim(p_representative_name), btrim(p_representative_rut), p_validity_days
  )
  on conflict (community_id) do update set
    community_rut = excluded.community_rut,
    address = excluded.address,
    commune = excluded.commune,
    company_name = excluded.company_name,
    company_rut = excluded.company_rut,
    representative_name = excluded.representative_name,
    representative_rut = excluded.representative_rut,
    validity_days = excluded.validity_days;
end;
$$;

/** Cambia la firma (PNG en base64) o la quita (null). La app la valida y la achica antes. */
create function public.set_certificate_signature(p_png_base64 text, p_width integer, p_height integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración cambia la firma.' using errcode = '42501';
  end if;
  if p_png_base64 is null then
    delete from public.certificate_signatures where community_id = v_community;
    return;
  end if;
  insert into public.certificate_signatures (community_id, png, width, height)
  values (v_community, decode(p_png_base64, 'base64'), p_width, p_height)
  on conflict (community_id) do update set png = excluded.png, width = excluded.width, height = excluded.height;
end;
$$;

/** La firma para la vista previa de la administración (base64), o nada. */
create function public.certificate_signature_preview()
returns table (png_base64 text, width integer, height integer, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select encode(s.png, 'base64'), s.width, s.height, s.updated_at
  from public.certificate_signatures s
  where s.community_id = public.current_community_id() and public.has_any_role('{admin,superadmin}');
$$;

revoke execute on function public.save_certificate_settings, public.set_certificate_signature,
  public.certificate_signature_preview from public, anon;
grant execute on function public.save_certificate_settings, public.set_certificate_signature,
  public.certificate_signature_preview to authenticated;

-- * ---------- Emitir y verificar ----------

-- * Aviso a la administración de cada certificado emitido.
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
    'downtime-reminder',
    'certificate-issued'
  )
);

/**
 * Emite un certificado para personas de la vivienda de quien lo pide: toma el folio, lo registra, avisa a la
 * administración y entrega todo lo que lleva el PDF (con la firma). Repite lo que la app revisa: la sección
 * encendida, los datos completos y la firma cargada.
 */
create function public.issue_residence_certificate(p_unit_id uuid, p_person_ids uuid[], p_purpose text)
returns table (
  id uuid,
  folio integer,
  code text,
  issued_at timestamptz,
  expires_at timestamptz,
  unit_label text,
  people jsonb,
  community_name text,
  community_rut text,
  address text,
  commune text,
  company_name text,
  company_rut text,
  representative_name text,
  representative_rut text,
  validity_days integer,
  signature_base64 text,
  signature_width integer,
  signature_height integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_settings public.certificate_settings;
  v_signature public.certificate_signatures;
  v_people jsonb;
  v_count integer;
  v_label text;
  v_cert public.residence_certificates;
begin
  if public.current_person_id() is null or not public.is_unit_member(p_unit_id) then
    raise exception 'Solo se emite para tu propia vivienda.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.community_settings s
    where s.community_id = v_community
      and 'residenceCertificatePdf' = any (s.enabled_toggles)
      and not ('maintenance' = any (s.disabled_toggles))
      and not ('residenceCertificate' = any (s.disabled_toggles))
  ) then
    raise exception 'El certificado en PDF está desactivado.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_purpose, '')) > 200 then
    raise exception 'El motivo admite hasta 200 caracteres.' using errcode = '22023';
  end if;

  select jsonb_agg(
           jsonb_build_object(
             'name', h.full_name,
             'document', case
               when h.rut is not null then 'RUT ' || h.rut
               when h.foreign_id is not null then 'Documento ' || h.foreign_id
             end
           ) order by h.full_name
         ),
         count(*)
  into v_people, v_count
  from public.unit_household(p_unit_id) h
  where h.id = any (p_person_ids);
  if coalesce(v_count, 0) = 0 or v_count <> (select count(distinct x) from unnest(p_person_ids) x) then
    raise exception 'Elige personas de tu vivienda.' using errcode = '22023';
  end if;

  -- * Bloquea la fila: el folio lo toma una emisión a la vez.
  select * into v_settings from public.certificate_settings s where s.community_id = v_community for update;
  select * into v_signature from public.certificate_signatures s where s.community_id = v_community;
  if v_settings.community_id is null or v_signature.community_id is null
     or '' in (v_settings.company_name, v_settings.company_rut, v_settings.representative_name,
               v_settings.representative_rut, v_settings.address, v_settings.commune) then
    raise exception 'La administración aún no completa los datos del certificado.' using errcode = '22023';
  end if;
  select u.label into v_label from public.units u where u.id = p_unit_id;

  update public.certificate_settings s set next_folio = s.next_folio + 1 where s.community_id = v_community;
  insert into public.residence_certificates as r (
    community_id, folio, unit_id, unit_label, people, purpose, requested_by, expires_at
  )
  values (
    v_community, v_settings.next_folio, p_unit_id, v_label, v_people, nullif(btrim(coalesce(p_purpose, '')), ''),
    public.current_person_id(), now() + make_interval(days => v_settings.validity_days)
  )
  returning * into v_cert;

  perform public.notify_people(
    v_community,
    public.administration_people(v_community),
    'certificate-issued',
    jsonb_build_object('certificateId', v_cert.id, 'folio', v_cert.folio, 'unitLabel', v_label)
  );

  return query select
    v_cert.id, v_cert.folio, v_cert.code, v_cert.issued_at, v_cert.expires_at, v_cert.unit_label, v_cert.people,
    (select c.name from public.communities c where c.id = v_community),
    v_settings.community_rut, v_settings.address, v_settings.commune, v_settings.company_name,
    v_settings.company_rut, v_settings.representative_name, v_settings.representative_rut, v_settings.validity_days,
    encode(v_signature.png, 'base64'), v_signature.width, v_signature.height;
end;
$$;

revoke execute on function public.issue_residence_certificate from public, anon;
grant execute on function public.issue_residence_certificate to authenticated;

/**
 * Verifica un certificado por su código (el QR): responde sin sesión solo folio, vivienda, nombres y fechas, nunca
 * el RUT. Un código que no existe (o ya se borró pasado su plazo) no responde nada.
 */
create function public.verify_residence_certificate(p_code text)
returns table (
  folio integer,
  community_name text,
  unit_label text,
  names text[],
  issued_at timestamptz,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.folio, c.name, r.unit_label,
         array(select p ->> 'name' from jsonb_array_elements(r.people) p),
         r.issued_at, r.expires_at
  from public.residence_certificates r
  join public.communities c on c.id = r.community_id
  where r.code = lower(btrim(p_code));
$$;

revoke execute on function public.verify_residence_certificate from public;
grant execute on function public.verify_residence_certificate to anon, authenticated;

-- * ---------- Plazo de conservación ----------

alter table public.community_settings
  add column certificate_retention_months integer not null default 12
    constraint community_settings_certificate_retention_check
      check (certificate_retention_months in (12, 18, 24, 36));

grant update (certificate_retention_months) on public.community_settings to authenticated;

/** Borra los certificados emitidos pasado su plazo (desde que vencieron) y sus avisos de la campana. */
create function public.purge_old_certificates() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform set_config('app.skip_audit', 'on', true);
  delete from public.residence_certificates r
  using public.community_settings s
  where s.community_id = r.community_id
    and r.expires_at < now() - make_interval(months => s.certificate_retention_months);
  get diagnostics deleted = row_count;
  delete from public.notifications n
  where n.kind = 'certificate-issued'
    and not exists (select 1 from public.residence_certificates r where r.id::text = n.data ->> 'certificateId');
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;
revoke execute on function public.purge_old_certificates from public, anon, authenticated;

select cron.schedule('purge-old-certificates', '25 5 * * 0', $$select public.purge_old_certificates()$$);

-- * El aviso de privacidad público informa también este plazo.
drop function public.public_privacy_notice(text);
create function public.public_privacy_notice(p_community text)
returns table (
  controller_name text, contact_email text,
  reservation_months integer, visitor_months integer, frequent_visitor_months integer, audit_months integer,
  inactive_person_months integer, maintenance_photo_months integer, notification_months integer,
  pet_months integer, parcel_months integer, announcement_months integer, logbook_months integer,
  certificate_months integer
)
language sql stable security definer
set search_path = ''
as $$
  select s.privacy_controller_name, s.privacy_contact_email,
    s.reservation_retention_months, s.visitor_retention_months,
    s.frequent_visitor_retention_months, s.audit_retention_months,
    s.inactive_person_retention_months, s.maintenance_photo_retention_months,
    s.notification_retention_months, s.pet_retention_months, s.parcel_retention_months,
    s.announcement_retention_months, s.logbook_retention_months, s.certificate_retention_months
  from public.community_settings s
  where s.community_id = p_community;
$$;
revoke execute on function public.public_privacy_notice from public;
grant execute on function public.public_privacy_notice to anon, authenticated;
