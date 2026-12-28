/**
 * * Segunda revisión de seguridad (2026-12-28): lo que entró desde el 2026-12-17.
 * * 1) Quien llega a una vivienda no ve ni descarga los certificados de quienes vivían antes (nombre, RUT y firma).
 * * 2) El motivo va en una sola línea: con saltos de línea agregaba párrafos al certificado firmado.
 * * 3) Cada vivienda emite hasta 5 certificados al día: cada uno toma un folio y avisa a la administración.
 * * 4) El celular en el directorio y la forma del cargo los decide solo la propia persona, también por la API.
 */

-- * 1) Certificados de la vivienda ------------------------------------------------------------------------------

/**
 * * De su vivienda y emitido desde que vive ahí (como unit_visitor_entries() con las visitas), o pedido por ella.
 */
create function public.can_see_certificate(p_unit_id uuid, p_requested_by uuid, p_issued_at timestamptz)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.is_unit_member(p_unit_id) and exists (
    select 1 from public.unit_members m
    where m.unit_id = p_unit_id
      and m.person_id = public.current_person_id()
      and (p_issued_at >= m.created_at or p_requested_by = m.person_id)
  );
$$;
-- ! Solo la usan las funciones de abajo.
revoke execute on function public.can_see_certificate from public, anon, authenticated;

create or replace function public.unit_residence_certificates(p_unit_id uuid)
returns table (
  id uuid,
  folio integer,
  unit_label text,
  people jsonb,
  purpose text,
  issued_at timestamptz,
  expires_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select r.id, r.folio, r.unit_label, r.people, r.purpose, r.issued_at, r.expires_at
  from public.residence_certificates r
  where r.community_id = public.current_community_id()
    and r.unit_id = p_unit_id
    and r.expires_at > now()
    and public.current_person_id() is not null
    and public.can_see_certificate(r.unit_id, r.requested_by, r.issued_at)
    and public.certificate_pdf_enabled(public.current_community_id())
  order by r.folio desc;
$$;

create or replace function public.residence_certificate_document(p_id uuid)
returns table (
  id uuid,
  folio integer,
  code text,
  issued_at timestamptz,
  expires_at timestamptz,
  unit_label text,
  people jsonb,
  purpose text,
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
  signature_height integer,
  logo_base64 text,
  logo_width integer,
  logo_height integer
)
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_cert public.residence_certificates;
  v_settings public.certificate_settings;
  v_signature public.certificate_signatures;
  v_logo public.certificate_logos;
begin
  if not public.certificate_pdf_enabled(v_community) then
    raise exception 'El certificado en PDF está desactivado.' using errcode = '42501';
  end if;
  select * into v_cert from public.residence_certificates r where r.id = p_id and r.community_id = v_community;
  if v_cert.id is null or v_cert.unit_id is null or public.current_person_id() is null
     or not public.can_see_certificate(v_cert.unit_id, v_cert.requested_by, v_cert.issued_at) then
    raise exception 'Ese certificado no es de tu vivienda.' using errcode = '42501';
  end if;
  if v_cert.expires_at <= now() then
    raise exception 'Ese certificado ya venció: descarga uno nuevo.' using errcode = '22023';
  end if;
  select * into v_settings from public.certificate_settings s where s.community_id = v_community;
  select * into v_signature from public.certificate_signatures s where s.community_id = v_community;
  select * into v_logo from public.certificate_logos l where l.community_id = v_community;
  if v_settings.community_id is null or v_signature.community_id is null then
    raise exception 'La administración aún no completa los datos del certificado.' using errcode = '22023';
  end if;

  return query select
    v_cert.id, v_cert.folio, v_cert.code, v_cert.issued_at, v_cert.expires_at, v_cert.unit_label, v_cert.people,
    v_cert.purpose, (select c.name from public.communities c where c.id = v_community),
    v_settings.community_rut, v_settings.address, v_settings.commune, v_settings.company_name,
    v_settings.company_rut, v_settings.representative_name, v_settings.representative_rut, v_settings.validity_days,
    encode(v_signature.png, 'base64'), v_signature.width, v_signature.height,
    encode(v_logo.png, 'base64'), v_logo.width, v_logo.height;
end;
$$;

-- * 2 y 3) Motivo en una línea y máximo por día -----------------------------------------------------------------

create or replace function public.issue_residence_certificate(p_unit_id uuid, p_person_ids uuid[], p_purpose text)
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
  signature_height integer,
  logo_base64 text,
  logo_width integer,
  logo_height integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_settings public.certificate_settings;
  v_signature public.certificate_signatures;
  v_logo public.certificate_logos;
  v_people jsonb;
  v_count integer;
  v_label text;
  v_cert public.residence_certificates;
  v_purpose text := nullif(btrim(regexp_replace(coalesce(p_purpose, ''), '\s+', ' ', 'g')), '');
  v_tz text;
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
  if char_length(coalesce(v_purpose, '')) > 200 then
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
  -- * Con la fila bloqueada, dos emisiones a la vez no pasan juntas el máximo del día (en la hora del condominio).
  select c.time_zone into v_tz from public.communities c where c.id = v_community;
  if (
    select count(*) from public.residence_certificates r
    where r.unit_id = p_unit_id
      and r.issued_at >= date_trunc('day', now() at time zone v_tz) at time zone v_tz
  ) >= 5 then
    raise exception 'Tu vivienda ya emitió 5 certificados hoy, el máximo por día. Puedes volver a descargar los vigentes.'
      using errcode = '22023';
  end if;
  select * into v_signature from public.certificate_signatures s where s.community_id = v_community;
  select * into v_logo from public.certificate_logos l where l.community_id = v_community;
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
    v_community, v_settings.next_folio, p_unit_id, v_label, v_people, v_purpose,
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
    encode(v_signature.png, 'base64'), v_signature.width, v_signature.height,
    encode(v_logo.png, 'base64'), v_logo.width, v_logo.height;
end;
$$;

-- * Los ya emitidos: el mismo motivo, en una línea.
update public.residence_certificates
set purpose = nullif(btrim(regexp_replace(purpose, '\s+', ' ', 'g')), '')
where purpose ~ '[\n\r\t]';

-- * 4) Lo que decide cada persona del comité --------------------------------------------------------------------

/**
 * * La administración edita people, pero no publica el celular de otra persona ni elige la forma de su cargo: eso lo
 * * hacen set_own_directory_phone() y set_own_committee_form(). Apagarlo o vaciarlo sí se puede (ej: al dejar el
 * * comité, clear_committee_responsible() vacía la forma). Sin sesión (SQL Editor, seed), sin restricciones.
 */
create function public.guard_directory_choices()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or new.id = public.current_person_id() then
    return new;
  end if;
  if new.directory_phone and (tg_op = 'INSERT' or not old.directory_phone) then
    raise exception 'Solo la propia persona muestra su celular en el directorio.' using errcode = '42501';
  end if;
  if new.committee_form is not null and (tg_op = 'INSERT' or new.committee_form is distinct from old.committee_form) then
    raise exception 'Solo la propia persona elige la forma de su cargo.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_directory_choices from public, anon, authenticated;
create trigger guard_directory_choices before insert or update on public.people
  for each row execute function public.guard_directory_choices();
