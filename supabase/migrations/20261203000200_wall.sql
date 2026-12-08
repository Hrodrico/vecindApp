-- * Muro: publicaciones con fotos y etiqueta, me gusta y comentarios; y el próximo evento del inicio.
-- * Publican: comité, encargado de eventos, administración y super administrador.
-- * Moderan (borran publicaciones y comentarios de otros): comité, administración y super administrador.
-- * Comentan y dan me gusta: todos los perfiles.

-- * Etiquetas que define el comité (Navidad, Fiestas Patrias, Avisos…): agrupan las publicaciones de todos los años.
create table public.wall_tags (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  -- * Una etiqueta que ya no se usa se desactiva: sus publicaciones la conservan.
  active boolean not null default true,
  unique (community_id, name),
  unique (community_id, id)
);

/**
 * * Autor: se copia al crear (nombre, perfil y vivienda) para mostrarlo a todos sin abrir la tabla
 * * people, que un vecino no puede leer (datos personales). Lo completa set_wall_author().
 */
create table public.wall_posts (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  author_id uuid references public.people (id) on delete set null,
  author_name text not null,
  author_role public.app_role not null,
  author_unit_id uuid references public.units (id) on delete set null,
  author_unit_label text,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 4000),
  tag_id uuid,
  -- * null mientras se suben las fotos (borrador, solo lo ve su autor); se publica al terminar.
  published_at timestamptz,
  unique (community_id, id),
  foreign key (community_id, tag_id) references public.wall_tags (community_id, id) on delete set null (tag_id)
);

create index wall_posts_feed_idx on public.wall_posts (community_id, published_at desc);
create index wall_posts_tag_idx on public.wall_posts (tag_id, published_at desc);

create table public.wall_photos (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  post_id uuid not null,
  -- * Ruta en el bucket "wall": <community_id>/<post_id>/<id>.webp
  storage_path text not null unique,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  -- * Posición en la publicación. Única: con el tope de la app (config.wall.maxPhotosPerPost), limita la cantidad.
  sort_order integer not null default 0 check (sort_order >= 0),
  unique (post_id, sort_order),
  foreign key (community_id, post_id) references public.wall_posts (community_id, id) on delete cascade
);

create index wall_photos_post_idx on public.wall_photos (post_id, sort_order);

create table public.wall_likes (
  community_id text not null,
  post_id uuid not null,
  person_id uuid not null references public.people (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, person_id),
  foreign key (community_id, post_id) references public.wall_posts (community_id, id) on delete cascade
);

create table public.wall_comments (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  post_id uuid not null,
  author_id uuid references public.people (id) on delete set null,
  author_name text not null,
  author_role public.app_role not null,
  author_unit_id uuid references public.units (id) on delete set null,
  author_unit_label text,
  body text not null check (length(trim(body)) between 1 and 1000),
  foreign key (community_id, post_id) references public.wall_posts (community_id, id) on delete cascade
);

create index wall_comments_post_idx on public.wall_comments (post_id);

-- * Aviso del próximo evento en el inicio (fecha, lugar y enlace al formulario o al grupo). Solo informativo.
create table public.upcoming_events (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  starts_at timestamptz not null,
  location text check (length(location) <= 120),
  -- * Enlace al formulario o al grupo de WhatsApp; la inscripción se hace fuera de la app.
  link_url text check (link_url ~ '^https://' and length(link_url) <= 500),
  note text check (length(note) <= 500)
);

create index upcoming_events_idx on public.upcoming_events (community_id, starts_at);

/**
 * * Completa el autor con la persona de la sesión: nadie publica ni comenta a nombre de otro. La
 * * vivienda la elige la app (quien tiene varias) y aquí se valida que sea suya. Al editar, no cambia.
 */
create function public.set_wall_author() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.people;
begin
  if tg_op = 'UPDATE' then
    new.author_id := old.author_id;
    new.author_name := old.author_name;
    new.author_role := old.author_role;
    new.author_unit_id := old.author_unit_id;
    new.author_unit_label := old.author_unit_label;
    return new;
  end if;
  select * into p from public.people where auth_user_id = (select auth.uid()) and active;
  if not found then
    raise exception 'Se necesita una sesión para publicar o comentar.' using errcode = '42501';
  end if;
  new.author_id := p.id;
  new.author_name := p.full_name;
  new.author_role := p.role;
  new.author_unit_label := null;
  if new.author_unit_id is not null then
    select u.label into new.author_unit_label
    from public.units u
    join public.unit_members m on m.unit_id = u.id
    where u.id = new.author_unit_id and m.person_id = p.id;
    if new.author_unit_label is null then
      new.author_unit_id := null;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.set_wall_author from public, anon, authenticated;

create trigger wall_posts_author before insert or update on public.wall_posts
  for each row execute function public.set_wall_author();
create trigger wall_comments_author before insert or update on public.wall_comments
  for each row execute function public.set_wall_author();

alter table public.wall_tags enable row level security;
alter table public.wall_posts enable row level security;
alter table public.wall_photos enable row level security;
alter table public.wall_likes enable row level security;
alter table public.wall_comments enable row level security;
alter table public.upcoming_events enable row level security;

-- * Lectura: todo el condominio. Las publicaciones en borrador, solo su autor.
create policy "miembros ven las etiquetas" on public.wall_tags
  for select to authenticated using (community_id = (select public.current_community_id()));
create policy "quien publica gestiona etiquetas" on public.wall_tags
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,events,admin,superadmin}')))
  -- ! with check repite el perfil: en `for all`, un insert solo evalúa with check.
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,events,admin,superadmin}')));

create policy "miembros ven las publicaciones" on public.wall_posts
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (published_at is not null or author_id = (select public.current_person_id()))
  );
create policy "quien publica crea publicaciones" on public.wall_posts
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and (select public.has_any_role('{committee,events,admin,superadmin}'))
  );
create policy "el autor edita su publicación" on public.wall_posts
  for update to authenticated
  using (author_id = (select public.current_person_id()) and (select public.has_any_role('{committee,events,admin,superadmin}')))
  with check (community_id = (select public.current_community_id()));
create policy "el autor y la moderación borran publicaciones" on public.wall_posts
  for delete to authenticated
  using (
    community_id = (select public.current_community_id())
    and (author_id = (select public.current_person_id()) or (select public.has_any_role('{committee,admin,superadmin}')))
  );

-- * Las fotos se ven si se ve su publicación (el RLS de wall_posts aplica dentro del exists).
create policy "miembros ven las fotos" on public.wall_photos
  for select to authenticated
  using (exists (select 1 from public.wall_posts p where p.id = post_id));
create policy "el autor agrega fotos a su publicación" on public.wall_photos
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and exists (select 1 from public.wall_posts p where p.id = post_id and p.author_id = (select public.current_person_id()))
  );
create policy "el autor y la moderación borran fotos" on public.wall_photos
  for delete to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{committee,admin,superadmin}'))
      or exists (select 1 from public.wall_posts p where p.id = post_id and p.author_id = (select public.current_person_id()))
    )
  );

create policy "miembros ven los me gusta" on public.wall_likes
  for select to authenticated using (community_id = (select public.current_community_id()));
create policy "cada uno da su me gusta" on public.wall_likes
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and person_id = (select public.current_person_id())
    and exists (select 1 from public.wall_posts p where p.id = post_id and p.published_at is not null)
  );
create policy "cada uno quita su me gusta" on public.wall_likes
  for delete to authenticated using (person_id = (select public.current_person_id()));

create policy "miembros ven los comentarios" on public.wall_comments
  for select to authenticated using (community_id = (select public.current_community_id()));
create policy "todos comentan publicaciones publicadas" on public.wall_comments
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and exists (select 1 from public.wall_posts p where p.id = post_id and p.published_at is not null)
  );
-- * Se publican de inmediato. El autor borra el suyo si se equivocó; el comité y la administración, si es ofensivo.
create policy "el autor y la moderación borran comentarios" on public.wall_comments
  for delete to authenticated
  using (
    community_id = (select public.current_community_id())
    and (author_id = (select public.current_person_id()) or (select public.has_any_role('{committee,admin,superadmin}')))
  );

create policy "miembros ven el próximo evento" on public.upcoming_events
  for select to authenticated using (community_id = (select public.current_community_id()));
create policy "quien publica gestiona el próximo evento" on public.upcoming_events
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,events,admin,superadmin}')))
  -- ! with check repite el perfil: en `for all`, un insert solo evalúa with check.
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,events,admin,superadmin}')));

grant select, insert, update, delete on public.wall_tags, public.wall_posts, public.wall_photos, public.upcoming_events to authenticated;
grant select, insert, delete on public.wall_likes, public.wall_comments to authenticated;

-- * Auditoría como el resto (quién publicó, borró o moderó). Los me gusta no: no aportan y harían ruido.
do $$
declare
  t text;
begin
  foreach t in array array['wall_tags', 'wall_posts', 'wall_photos', 'wall_comments', 'upcoming_events'] loop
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

/**
 * * Fotos en un bucket privado: solo las ve quien tiene sesión en ese condominio (la primera carpeta
 * * de la ruta es el community_id). La app las sirve desde su propio dominio con la sesión del usuario.
 * ! El límite del bucket (2 MB) es un tope de seguridad; el peso real lo fija config.wall en cada
 * ! condominio y la app comprime las fotos antes de subirlas.
 */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wall', 'wall', false, 2097152, '{image/webp,image/jpeg}')
on conflict (id) do nothing;

create policy "miembros ven las fotos del muro" on storage.objects
  for select to authenticated
  using (bucket_id = 'wall' and (storage.foldername(name))[1] = (select public.current_community_id()));
create policy "quien publica sube fotos al muro" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'wall'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (select public.has_any_role('{committee,events,admin,superadmin}'))
  );
create policy "el autor y la moderación borran fotos del muro" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'wall'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (owner_id = (select auth.uid())::text or (select public.has_any_role('{committee,admin,superadmin}')))
  );
