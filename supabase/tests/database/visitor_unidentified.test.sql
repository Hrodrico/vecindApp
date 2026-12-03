-- * Tests de los repartidores y transportes registrados sin identificar (pgTAP).
begin;
select plan(7);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');

select lives_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'delivery', 'Lucía', 'Gómez', '12345678-5', 'none')$$,
  'un repartidor identificado entra como cualquier visita'
);
select lives_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, unidentified, plate, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'ride', true, 'BBCC12', 'none')$$,
  'un transporte sin identificar entra con su patente'
);
select lives_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, unidentified, description, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'delivery', true, 'Rappi, bicicleta roja', 'none')$$,
  'un repartidor a pie sin identificar entra con una descripción'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, unidentified, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'delivery', true, 'none')$$,
  '23514', null, 'pero sin patente ni descripción no'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, unidentified, plate, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', true, 'BBCC12', 'none')$$,
  '23514', null, 'una visita o un servicio siempre se identifican'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, unidentified, first_name, last_name, plate, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'ride', true, 'Con', 'Nombre', 'BBCC12', 'none')$$,
  '23514', null, 'sin identificar no guarda nombre'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, rut, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'ride', '12345678-5', 'none')$$,
  '23514', null, 'identificado lleva nombre y apellido'
);

select * from finish();
rollback;
