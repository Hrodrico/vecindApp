/**
 * * Volver a descargar un certificado de residencia: la vivienda ve sus certificados vigentes y descarga el mismo
 * * PDF (mismo folio, código y vigencia) en otro equipo, sin emitir uno nuevo ni avisar otra vez a la administración.
 * ! residence_certificates la lee solo la administración (RLS): estas funciones entregan a la vivienda solo los
 * ! suyos, mientras estén vigentes y con la sección encendida, como issue_residence_certificate().
 */

-- * La sección "Certificado en PDF" encendida (y Solicitudes y el certificado, sin apagar).
create function public.certificate_pdf_enabled(p_community text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_settings s
    where s.community_id = p_community
      and 'residenceCertificatePdf' = any (s.enabled_toggles)
      and not ('maintenance' = any (s.disabled_toggles))
      and not ('residenceCertificate' = any (s.disabled_toggles))
  );
$$;

revoke execute on function public.certificate_pdf_enabled from public, anon, authenticated;

-- * Los certificados vigentes de una vivienda, para cualquiera de sus personas.
create function public.unit_residence_certificates(p_unit_id uuid)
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
    and public.is_unit_member(p_unit_id)
    and public.certificate_pdf_enabled(public.current_community_id())
  order by r.folio desc;
$$;

revoke execute on function public.unit_residence_certificates from public, anon;
grant execute on function public.unit_residence_certificates to authenticated;

-- * Lo mismo que entrega la emisión, para armar otra vez el PDF de un certificado vigente de la propia vivienda.
create function public.residence_certificate_document(p_id uuid)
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
     or not public.is_unit_member(v_cert.unit_id) then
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

revoke execute on function public.residence_certificate_document from public, anon;
grant execute on function public.residence_certificate_document to authenticated;
