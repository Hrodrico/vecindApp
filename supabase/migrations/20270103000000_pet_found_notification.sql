/**
 * * Mascota encontrada: avisa a todo el condominio (como cuando se perdió) y cierra los avisos de "se perdió".
 * * Un vecino solo ve la ficha mientras está perdida: el aviso antiguo llevaba a una página que ya no existe
 * * para él, así que pasa a decir que ya apareció y deja de enlazar a la ficha.
 */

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
    'pet-found'
  )
);

/**
 * * Deja de estar perdida: encontrada (sigue activa) o dada de baja. Los avisos de "se perdió" quedan con
 * * `resolved` (`found` o `inactive`) y, si fue encontrada, llega el aviso nuevo a los mismos de antes.
 */
create function public.notify_pet_found() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.notifications
  set data = data || jsonb_build_object('resolved', case when new.active then 'found' else 'inactive' end)
  where kind = 'pet-lost' and data ->> 'petId' = new.id::text and not data ? 'resolved';

  if new.active then
    perform public.notify_people(
      new.community_id,
      array(
        select id from public.people
        where community_id = new.community_id and active
          and not exists (
            select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.pets
          )
      ),
      'pet-found',
      jsonb_build_object(
        'petId', new.id,
        'name', new.name,
        'species', new.species,
        'unitLabel', (select label from public.units where id = new.unit_id)
      )
    );
  end if;
  return null;
end;
$$;

revoke execute on function public.notify_pet_found from public, anon, authenticated;

-- * Sin "of lost_at": al darla de baja, lost_at lo limpia un trigger previo y no la sentencia.
create trigger notify_pet_found after update on public.pets
  for each row when (old.lost_at is not null and new.lost_at is null)
  execute function public.notify_pet_found();
