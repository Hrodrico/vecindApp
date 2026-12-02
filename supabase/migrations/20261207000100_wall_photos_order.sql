/**
 * * Ordenar las fotos de una publicación (ej: se subieron desordenadas y se quiere el orden en que
 * * pasó el evento). Su autor o la moderación, igual que agregarlas o quitarlas.
 */

/**
 * ! La posición sigue siendo única, pero se revisa al final de cada sentencia (deferrable): así un
 * ! solo update intercambia posiciones sin chocar a medio camino.
 */
alter table public.wall_photos drop constraint wall_photos_post_id_sort_order_key;
alter table public.wall_photos
  add constraint wall_photos_post_id_sort_order_key unique (post_id, sort_order) deferrable initially immediate;

create policy "el autor y la moderación ordenan fotos" on public.wall_photos
  for update to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{committee,admin,superadmin}'))
      or exists (select 1 from public.wall_posts p where p.id = post_id and p.author_id = (select public.current_person_id()))
    )
  )
  with check (community_id = (select public.current_community_id()));

-- * Solo la posición se puede cambiar: la ruta, la publicación y las medidas quedan fijas.
revoke update on public.wall_photos from authenticated;
grant update (sort_order) on public.wall_photos to authenticated;

/**
 * * Deja las fotos en el orden de p_photo_ids (posiciones 0, 1, 2…). Debe traer cada foto de la
 * * publicación una sola vez. Security invoker: el RLS de arriba decide quién puede.
 */
create function public.reorder_wall_photos(p_post_id uuid, p_photo_ids uuid[]) returns void
language plpgsql security invoker
set search_path = ''
as $$
declare
  total integer;
  updated integer;
begin
  select count(*) into total from public.wall_photos where post_id = p_post_id;
  if total = 0
    or total <> coalesce(array_length(p_photo_ids, 1), 0)
    or total <> (select count(distinct x.photo_id) from unnest(p_photo_ids) as x (photo_id))
    or exists (
      select 1 from unnest(p_photo_ids) as x (photo_id)
      where not exists (select 1 from public.wall_photos w where w.id = x.photo_id and w.post_id = p_post_id)
    )
  then
    raise exception 'El orden debe traer cada foto de la publicación una sola vez.' using errcode = '22023';
  end if;

  update public.wall_photos w set sort_order = o.position - 1
  from unnest(p_photo_ids) with ordinality as o (photo_id, position)
  where w.id = o.photo_id and w.post_id = p_post_id;
  get diagnostics updated = row_count;
  if updated <> total then
    raise exception 'Sin permiso para ordenar las fotos de esta publicación.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.reorder_wall_photos from public, anon;
grant execute on function public.reorder_wall_photos to authenticated;
