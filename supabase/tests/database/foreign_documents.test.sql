-- * Tests de personas extranjeras sin RUT (pgTAP): visitas y vecinos con pasaporte o documento.
begin;
select plan(6);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.units (id, community_id, code, label) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-condo', 'casa-1', 'Casa 1');

select lives_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, foreign_id, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Lucía', 'Gómez', 'AAB123456', 'none')$$,
  'una visita extranjera entra con su pasaporte'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Sin', 'Documento', 'none')$$,
  '23514', null, 'pero toda visita trae RUT o documento'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, rut, foreign_id, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Dos', 'Documentos', '12345678-5', 'AAB123456', 'none')$$,
  '23514', null, 'y no los dos a la vez'
);
select throws_ok(
  $$insert into public.visitor_entries (community_id, unit_id, kind, first_name, last_name, foreign_id, parking)
    values ('test-condo', '00000000-0000-0000-0000-0000000000a1', 'visit', 'Mal', 'Formato', 'ab-12', 'none')$$,
  '23514', null, 'el documento va normalizado (letras y números en mayúsculas)'
);
select lives_ok(
  $$insert into public.people (community_id, full_name, foreign_id) values ('test-condo', 'Residente Temporal', 'X1234567')$$,
  'un residente extranjero guarda su documento'
);
select throws_ok(
  $$insert into public.people (community_id, full_name, foreign_id) values ('test-condo', 'Otro', 'X1234567')$$,
  '23505', null, 'que no se repite en el condominio'
);

select * from finish();
rollback;
