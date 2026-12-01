-- * Auditoría: quién y cuándo creó, cambió o borró cada registro, para resolver dudas o disputas
-- * (ej: quién canceló una reserva, quién puso un estacionamiento en mantención, quién cambió un teléfono).
-- * Dos niveles: columnas en cada fila (último cambio) y audit_log (historial completo, con plazo).

-- * Persona de la sesión (null si el cambio lo hace el sistema: importación, pg_cron, triggers de auth).
-- * Sin claves foráneas a people: la huella se conserva aunque la persona se elimine.

create function public.set_audit_fields() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := public.current_person_id();
  else
    -- ! Lo creado no se reescribe: ni la fecha ni el autor.
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := public.current_person_id();
  return new;
end;
$$;

create table public.audit_log (
  id bigint generated always as identity primary key,
  community_id text,
  table_name text not null,
  -- * Id del registro (o clave compuesta, ej: "<unit_id>:<person_id>" en unit_members).
  record_id text,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_person_id uuid,
  actor_user_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_community_idx on public.audit_log (community_id, created_at desc);
create index audit_log_record_idx on public.audit_log (table_name, record_id);

create function public.write_audit_log() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
begin
  if current_setting('app.skip_audit', true) = 'on' then
    return null;
  end if;
  -- * Un UPDATE que no cambia nada (salvo los campos de auditoría) no se registra.
  if tg_op = 'UPDATE'
    and (v_old - '{updated_at,updated_by}'::text[]) = (v_new - '{updated_at,updated_by}'::text[]) then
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

revoke execute on function public.set_audit_fields, public.write_audit_log from public, anon, authenticated;

-- * Columnas de auditoría y triggers en cada tabla que la gente edita.
do $$
declare
  t text;
begin
  foreach t in array array[
    'communities', 'community_settings', 'units', 'people', 'unit_members', 'vehicles', 'parking_spots', 'parking_reservations'
  ] loop
    execute format(
      'alter table public.%I
         add column if not exists created_at timestamptz not null default now(),
         add column if not exists created_by uuid,
         add column if not exists updated_at timestamptz not null default now(),
         add column if not exists updated_by uuid',
      t
    );
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_audit_fields()',
      t || '_audit_fields', t
    );
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      t || '_audit_log', t
    );
  end loop;
end;
$$;

alter table public.audit_log enable row level security;

-- ! Tiene datos personales (antes y después de cada cambio): solo administración y super administrador.
create policy "administración lee la auditoría" on public.audit_log
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

-- * Solo lectura: nadie escribe ni borra la auditoría desde la API (la llenan los triggers).
grant select on public.audit_log to authenticated;

-- * La auditoría se borra pasado audit_retention_months (datos personales). Corre a diario con pg_cron.
create function public.purge_old_audit_log() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  delete from public.audit_log a
  using public.community_settings s
  where s.community_id = a.community_id
    and a.created_at < now() - make_interval(months => s.audit_retention_months);
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

revoke execute on function public.purge_old_audit_log from public, anon, authenticated;

select cron.schedule('purge-old-audit-log', '45 4 * * *', $$select public.purge_old_audit_log()$$);
