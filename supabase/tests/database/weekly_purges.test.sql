-- * Las tareas de borrado por plazo corren una vez por semana (domingos) y no quedan duplicadas.
begin;
select plan(2);

select results_eq(
  $$select jobname::text, schedule::text from cron.job where jobname like 'purge-%' order by jobname$$,
  $$values
    ('purge-inactive-people', '50 4 * * 0'),
    ('purge-old-announcements', '10 5 * * 0'),
    ('purge-old-audit-log', '45 4 * * 0'),
    ('purge-old-certificates', '25 5 * * 0'),
    ('purge-old-concierge-data', '58 4 * * 0'),
    ('purge-old-frequent-visitors', '50 4 * * 0'),
    ('purge-old-logbook', '15 5 * * 0'),
    ('purge-old-notifications', '55 4 * * 0'),
    ('purge-old-parcels', '5 5 * * 0'),
    ('purge-old-parking-reservations', '30 4 * * 0'),
    ('purge-old-pet-notices', '40 5 * * 0'),
    ('purge-old-pet-reports', '45 5 * * 0'),
    ('purge-old-pets', '0 5 * * 0'),
    ('purge-old-visitor-entries', '40 4 * * 0'),
    ('purge-old-visitor-passes', '42 4 * * 0')$$,
  'cada tarea de borrado corre los domingos, una sola vez'
);
select is(
  (select schedule::text from cron.job where jobname = 'check-cloud-usage'), '0 11 * * *',
  'el aviso del espacio en la nube sigue diario'
);

select * from finish();
rollback;
