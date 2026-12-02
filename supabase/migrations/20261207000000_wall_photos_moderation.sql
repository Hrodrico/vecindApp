/**
 * * La moderación (comité, administración y super administrador) también agrega fotos a una
 * * publicación ajena, ej: cuando su autor olvidó una. Igual que al quitarlas. Solo a publicadas:
 * * el exists aplica el RLS de wall_posts y la moderación no ve borradores ajenos.
 * * El bucket "wall" ya permite subir a esos perfiles ("quien publica sube fotos al muro").
 */
drop policy "el autor agrega fotos a su publicación" on public.wall_photos;

create policy "el autor y la moderación agregan fotos" on public.wall_photos
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and (
      exists (select 1 from public.wall_posts p where p.id = post_id and p.author_id = (select public.current_person_id()))
      or (
        (select public.has_any_role('{committee,admin,superadmin}'))
        and exists (select 1 from public.wall_posts p where p.id = post_id and p.published_at is not null)
      )
    )
  );
