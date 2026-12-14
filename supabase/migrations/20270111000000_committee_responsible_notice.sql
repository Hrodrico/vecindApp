/**
 * * A quien la administración nombra responsable del comité le llega un aviso a la campana. Si deja de serlo, el
 * * aviso se borra: lo que puede hacer se arma al leerlo y ya no aplica.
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
    'pet-found',
    'parcel-arrived',
    'parcel-reminder',
    'parcel-picked-up',
    'parcel-closed',
    'parcel-not-mine',
    'parcel-refused',
    'parcel-unclaimed',
    'frequent-arrived',
    'pass-arrived',
    'contractor-authorized',
    'work-permit-requested',
    'work-permit-granted',
    'work-permit-extended',
    'work-permit-cancelled',
    'committee-responsible'
  )
);

create function public.notify_committee_responsible()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.committee_responsible then
    perform public.notify_people(new.community_id, array[new.id], 'committee-responsible', '{}');
  else
    delete from public.notifications where person_id = new.id and kind = 'committee-responsible';
  end if;
  return null;
end;
$$;
revoke execute on function public.notify_committee_responsible() from public, anon, authenticated;

-- * Sin "of committee_responsible": al cambiar de perfil, la marca la quita otro trigger (clear_committee_responsible).
create trigger notify_committee_responsible
  after update on public.people
  for each row
  when (old.committee_responsible is distinct from new.committee_responsible)
  execute function public.notify_committee_responsible();
