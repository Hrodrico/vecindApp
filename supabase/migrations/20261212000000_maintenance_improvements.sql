/**
 * * Mejoras de mantención: "A mí también me pasa", preguntas y respuestas, fotos del después, editar o
 * * retirar la propia, confirmar si quedó resuelto y los correos de aviso.
 */

/**
 * ! Quién reportó no lo ve el resto del condominio (evita conflictos entre vecinos): RLS no oculta
 * ! columnas, así que el nombre sale de la tabla y solo lo entrega maintenance_reporter() a la gestión.
 */
alter table public.maintenance_requests drop column reporter_name;

-- * "A mí también me pasa": vecinos que apoyan un problema común pendiente en vez de reportarlo de nuevo.
create table public.maintenance_supports (
  community_id text not null,
  request_id uuid not null,
  person_id uuid not null references public.people (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (request_id, person_id),
  foreign key (community_id, request_id) references public.maintenance_requests (community_id, id) on delete cascade
);

alter table public.maintenance_supports enable row level security;

create policy "se ven los apoyos de las solicitudes visibles" on public.maintenance_supports
  for select to authenticated
  using (exists (select 1 from public.maintenance_requests r where r.id = request_id));
create policy "cada uno apoya una común pendiente" on public.maintenance_supports
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and person_id = (select public.current_person_id())
    and exists (
      select 1 from public.maintenance_requests r
      where r.id = request_id and r.scope = 'common' and r.status in ('open', 'in_progress')
    )
  );
create policy "cada uno quita su apoyo" on public.maintenance_supports
  for delete to authenticated
  using (person_id = (select public.current_person_id()));

-- * Preguntas y respuestas entre quien reportó (o su vivienda) y la gestión.
create table public.maintenance_comments (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  request_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  author_id uuid references public.people (id) on delete set null,
  author_name text,
  foreign key (community_id, request_id) references public.maintenance_requests (community_id, id) on delete cascade
);

create index maintenance_comments_request_idx on public.maintenance_comments (request_id);

create trigger maintenance_comments_author before insert on public.maintenance_comments
  for each row execute function public.set_maintenance_author();

alter table public.maintenance_comments enable row level security;

create policy "se ven las preguntas de las solicitudes visibles" on public.maintenance_comments
  for select to authenticated
  using (exists (select 1 from public.maintenance_requests r where r.id = request_id));
create policy "preguntan quien reportó, su vivienda y la gestión" on public.maintenance_comments
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{committee,admin,superadmin}'))
      or exists (
        select 1 from public.maintenance_requests r
        where r.id = request_id
          and (r.reporter_id = (select public.current_person_id()) or (r.scope = 'unit' and public.is_unit_member(r.unit_id)))
      )
    )
  );

grant select, insert, delete on public.maintenance_supports to authenticated;
grant select, insert on public.maintenance_comments to authenticated;

alter table public.maintenance_comments
  add column created_at timestamptz not null default now(),
  add column created_by uuid,
  add column updated_at timestamptz not null default now(),
  add column updated_by uuid;
create trigger maintenance_comments_audit_fields before insert or update on public.maintenance_comments
  for each row execute function public.set_audit_fields();
create trigger maintenance_comments_audit_log after insert or update or delete on public.maintenance_comments
  for each row execute function public.write_audit_log();

/**
 * * El autor de las preguntas también lo pone la base desde la sesión (como en el historial). El nombre
 * * se guarda solo si escribe la gestión: el de un vecino (quien reportó) lo leería todo el condominio.
 */
create or replace function public.set_maintenance_author() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.people;
begin
  if tg_table_name = 'maintenance_requests' and tg_op = 'UPDATE' then
    new.reporter_id := old.reporter_id;
    if new.status is distinct from old.status then
      if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
      if new.status in ('resolved', 'discarded') then new.resolved_at := now(); end if;
      if new.status in ('open', 'in_progress') then
        new.resolved_at := null;
        -- * Al reabrirse, la confirmación anterior ya no vale.
        new.confirmed_at := null;
        new.confirmed_by_reporter := null;
      end if;
    end if;
    return new;
  end if;

  -- * Sin sesión (seed, SQL Editor, importación): se respeta lo indicado.
  if (select auth.uid()) is null then
    return new;
  end if;
  select * into p from public.people where auth_user_id = (select auth.uid()) and active;
  if not found then
    raise exception 'Se necesita una sesión para reportar o actualizar una solicitud.' using errcode = '42501';
  end if;
  if tg_table_name = 'maintenance_requests' then
    new.reporter_id := p.id;
  else
    new.author_id := p.id;
    new.author_name := case when p.role in ('committee', 'admin', 'superadmin') then p.full_name end;
  end if;
  return new;
end;
$$;

-- * Fotos del después: las del trabajo hecho, que sube la gestión al resolver.
alter table public.maintenance_photos
  add column kind text not null default 'report' check (kind in ('report', 'resolution'));

drop policy "quien reportó y la gestión agregan fotos" on public.maintenance_photos;
create policy "quien reportó y la gestión agregan fotos" on public.maintenance_photos
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{committee,admin,superadmin}'))
      or (
        kind = 'report'
        and exists (
          select 1 from public.maintenance_requests r
          where r.id = request_id and r.reporter_id = (select public.current_person_id())
        )
      )
    )
  );

-- * ¿Quedó resuelto? Lo confirma quien reportó o la cierra la gestión; sin respuesta, la app la da por confirmada.
alter table public.maintenance_requests
  add column confirmed_at timestamptz,
  -- * true: la confirmó quien reportó; false: la cerró la gestión.
  add column confirmed_by_reporter boolean;

/**
 * * Quien reportó (y solo mientras siga abierta) corrige su solicitud o la retira. Security definer:
 * * sin permiso de escritura directo, así no puede cambiar el tipo, la vivienda ni el responsable.
 */
create function public.edit_own_maintenance(
  p_id uuid,
  p_title text,
  p_description text,
  p_category text,
  p_priority public.maintenance_priority
) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.maintenance_requests
  set title = p_title, description = p_description, category = p_category, priority = p_priority
  where id = p_id and reporter_id = public.current_person_id() and status = 'open';
  if not found then
    raise exception 'Solo quien la reportó la edita, y mientras siga abierta.' using errcode = '42501';
  end if;
end;
$$;

create function public.withdraw_own_maintenance(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text;
begin
  update public.maintenance_requests set status = 'discarded'
  where id = p_id and reporter_id = public.current_person_id() and status = 'open'
  returning community_id into v_community;
  if not found then
    raise exception 'Solo quien la reportó la retira, y mientras siga abierta.' using errcode = '42501';
  end if;
  insert into public.maintenance_updates (community_id, request_id, status, note)
  values (v_community, p_id, 'discarded', 'Retirada por quien la reportó.');
end;
$$;

/**
 * * Respuesta a "¿Quedó resuelto?" de una resuelta sin confirmar: quien la reportó dice que sí
 * * (confirmada) o que no (se reabre con su nota); la gestión puede cerrarla definitivamente.
 * * El plazo para responder (config.maintenance.confirmAfterDays) lo aplica la app.
 */
create function public.confirm_maintenance(p_id uuid, p_ok boolean, p_note text default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.maintenance_requests;
  v_manager boolean := public.has_any_role('{committee,admin,superadmin}');
begin
  select * into r from public.maintenance_requests
  where id = p_id and community_id = public.current_community_id() and status = 'resolved' and confirmed_at is null
  for update;
  if not found then
    raise exception 'La solicitud no está resuelta o ya se confirmó.' using errcode = '22023';
  end if;
  if r.reporter_id = public.current_person_id() then
    if p_ok then
      update public.maintenance_requests set confirmed_at = now(), confirmed_by_reporter = true where id = p_id;
    else
      update public.maintenance_requests set status = 'open' where id = p_id;
      insert into public.maintenance_updates (community_id, request_id, status, note)
      values (r.community_id, p_id, 'open', coalesce(nullif(btrim(p_note), ''), 'Quien la reportó indica que no quedó resuelto.'));
    end if;
  elsif v_manager and p_ok then
    update public.maintenance_requests set confirmed_at = now(), confirmed_by_reporter = false where id = p_id;
  else
    raise exception 'Solo quien la reportó confirma; la gestión solo la cierra.' using errcode = '42501';
  end if;
end;
$$;

/** * Nombre y correo de quien reportó (para mostrarlo y avisarle cambios). Solo la gestión. */
create function public.maintenance_reporter(p_id uuid) returns table (name text, email text)
language sql stable security definer
set search_path = ''
as $$
  select p.full_name, case when p.active then p.email::text end
  from public.maintenance_requests r
  join public.people p on p.id = r.reporter_id
  where r.id = p_id
    and r.community_id = public.current_community_id()
    and public.has_any_role('{committee,admin,superadmin}');
$$;

/**
 * * Correos de la administración del condominio (cuentas de perfil admin), para avisar una urgente.
 * ! Cualquier persona del condominio la puede pedir (quien reporta dispara el aviso): solo devuelve
 * ! cuentas de administración, que son de la oficina, no de vecinos.
 */
create function public.maintenance_alert_emails() returns setof text
language sql stable security definer
set search_path = ''
as $$
  select p.email::text from public.people p
  where p.community_id = public.current_community_id() and p.role = 'admin' and p.active and p.email is not null;
$$;

revoke execute on function public.edit_own_maintenance, public.withdraw_own_maintenance, public.confirm_maintenance,
  public.maintenance_reporter, public.maintenance_alert_emails from public, anon;
grant execute on function public.edit_own_maintenance, public.withdraw_own_maintenance, public.confirm_maintenance,
  public.maintenance_reporter, public.maintenance_alert_emails to authenticated;
