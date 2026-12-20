/**
 * * Indicadores favoritos: hasta 4 por persona, que se ven en su inicio. Es una preferencia de la persona, como
 * * notification_settings: cada uno lee solo los suyos y se escriben solo con set_indicator_favorite().
 * * La clave es "área:indicador" (ej: "solicitudes:reportadas"); la app decide qué muestra cada una y la ignora si
 * * el perfil ya no la ve o el módulo se apagó.
 */
create table public.indicator_favorites (
  person_id uuid not null references public.people (id) on delete cascade,
  community_id text not null references public.communities (id) on delete cascade,
  key text not null check (key ~ '^[a-z-]+:[a-z0-9._-]+$' and length(key) <= 80),
  created_at timestamptz not null default now(),
  primary key (person_id, key)
);

alter table public.indicator_favorites enable row level security;

create policy "cada persona ve sus indicadores favoritos" on public.indicator_favorites
  for select to authenticated
  using (person_id = (select public.current_person_id()));

grant select on public.indicator_favorites to authenticated;

/**
 * * Marca o desmarca un favorito de quien llama. Con 4 ya marcados, rechaza el quinto (la app repite el número en
 * * MAX_INDICATOR_FAVORITES). Bloquea la persona mientras cuenta: dos toques a la vez no pasan del máximo.
 */
create function public.set_indicator_favorite(p_key text, p_favorite boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor public.people;
begin
  select * into actor from public.people where id = public.current_person_id() and active for update;
  if not found then
    raise exception 'Inicia sesión para elegir tus favoritos.' using errcode = '42501';
  end if;
  if p_key is null or p_key !~ '^[a-z-]+:[a-z0-9._-]+$' or length(p_key) > 80 then
    raise exception 'Ese indicador no existe.' using errcode = '22023';
  end if;
  if not p_favorite then
    delete from public.indicator_favorites where person_id = actor.id and key = p_key;
    return;
  end if;
  if exists (select 1 from public.indicator_favorites where person_id = actor.id and key = p_key) then
    return;
  end if;
  if (select count(*) from public.indicator_favorites where person_id = actor.id) >= 4 then
    raise exception 'Puedes tener hasta 4 favoritos: quita uno para agregar otro.' using errcode = 'P0001';
  end if;
  insert into public.indicator_favorites (person_id, community_id, key) values (actor.id, actor.community_id, p_key);
end;
$$;

revoke execute on function public.set_indicator_favorite from public, anon;
grant execute on function public.set_indicator_favorite to authenticated;
