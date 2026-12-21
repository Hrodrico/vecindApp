-- * Logo de la administración en el certificado de residencia en PDF: lo carga la administración, como la firma,
-- * y va arriba a la derecha (a la izquierda, el símbolo del condominio, que sale de la config). Es opcional: sin él,
-- * el certificado se emite igual.

-- * Aparte y sin la auditoría de antes y después, como la firma: guardaría la imagen entera en cada cambio.
create table public.certificate_logos (
  community_id text primary key references public.communities (id) on delete cascade,
  png bytea not null check (octet_length(png) between 1 and 300000),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create trigger certificate_logos_audit_fields before insert or update on public.certificate_logos
  for each row execute function public.set_audit_fields();

-- * Sin políticas: nadie la lee ni la escribe directo, todo pasa por las funciones.
alter table public.certificate_logos enable row level security;

/** Cambia el logo de la administración (PNG en base64) o lo quita (null). La app lo valida y lo achica antes. */
create function public.set_certificate_logo(p_png_base64 text, p_width integer, p_height integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración cambia el logo.' using errcode = '42501';
  end if;
  if p_png_base64 is null then
    delete from public.certificate_logos where community_id = v_community;
    return;
  end if;
  insert into public.certificate_logos (community_id, png, width, height)
  values (v_community, decode(p_png_base64, 'base64'), p_width, p_height)
  on conflict (community_id) do update set png = excluded.png, width = excluded.width, height = excluded.height;
end;
$$;

/** El logo para la vista previa de la administración (base64), o nada. */
create function public.certificate_logo_preview()
returns table (png_base64 text, width integer, height integer, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select encode(l.png, 'base64'), l.width, l.height, l.updated_at
  from public.certificate_logos l
  where l.community_id = public.current_community_id() and public.has_any_role('{admin,superadmin}');
$$;

revoke execute on function public.set_certificate_logo, public.certificate_logo_preview from public, anon;
grant execute on function public.set_certificate_logo, public.certificate_logo_preview to authenticated;

-- * La emisión entrega también el logo (cambia lo que devuelve: se vuelve a crear).
drop function public.issue_residence_certificate(uuid, uuid[], text);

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
    encode(v_signature.png, 'base64'), v_signature.width, v_signature.height,
    encode(v_logo.png, 'base64'), v_logo.width, v_logo.height;
end;
$$;

revoke execute on function public.issue_residence_certificate from public, anon;
grant execute on function public.issue_residence_certificate to authenticated;
