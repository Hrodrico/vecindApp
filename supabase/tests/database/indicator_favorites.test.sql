-- * Tests de los indicadores favoritos (pgTAP): hasta 4 por persona, cada uno ve solo los suyos y no se escriben
-- * directo en la tabla. Se revierte al final.
begin;
select plan(8);

insert into public.communities (id, name) values ('test-condo', 'Condominio de prueba');
insert into public.community_settings (community_id) values ('test-condo');
insert into public.people (id, community_id, full_name, email, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'Ana Demo', 'if-ana@demo.invalid', 'resident'),
  ('00000000-0000-0000-0000-0000000000b2', 'test-condo', 'Beto Demo', 'if-beto@demo.invalid', 'admin');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'if-ana@demo.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'if-beto@demo.invalid');

create function pg_temp.login(p_digit text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub": "00000000-0000-0000-0000-0000000000c%s", "role": "authenticated"}', p_digit), true);
$$;

set local role authenticated;
select pg_temp.login('1');
select public.set_indicator_favorite('estacionamientos:reservas', true);
select public.set_indicator_favorite('solicitudes:reportadas', true);
select public.set_indicator_favorite('solicitudes:reportadas', true);
select public.set_indicator_favorite('tu-vivienda:own.parcels', true);
select public.set_indicator_favorite('solicitudes:resueltas', true);
select is((select count(*)::int from public.indicator_favorites), 4, 'marca hasta 4, sin repetir');
select throws_ok(
  $$select public.set_indicator_favorite('visitas:visitas', true)$$,
  'P0001', 'Puedes tener hasta 4 favoritos: quita uno para agregar otro.', 'el quinto se rechaza'
);
select public.set_indicator_favorite('solicitudes:resueltas', false);
select public.set_indicator_favorite('visitas:visitas', true);
select ok(
  exists (select 1 from public.indicator_favorites where key = 'visitas:visitas')
    and not exists (select 1 from public.indicator_favorites where key = 'solicitudes:resueltas'),
  'al quitar uno, se puede agregar otro'
);
select throws_ok(
  $$select public.set_indicator_favorite('No Vale', true)$$,
  '22023', 'Ese indicador no existe.', 'una clave mal formada se rechaza'
);
select throws_ok(
  $$insert into public.indicator_favorites (person_id, community_id, key)
    values ('00000000-0000-0000-0000-0000000000b1', 'test-condo', 'muro:publicaciones')$$,
  '42501', null, 'no se escribe directo en la tabla'
);

-- * Otra persona no ve los de Ana y tiene los suyos.
select pg_temp.login('2');
select is((select count(*)::int from public.indicator_favorites), 0, 'nadie ve los favoritos de otro');
select public.set_indicator_favorite('caseta:sin-identificar', true);
select is((select count(*)::int from public.indicator_favorites), 1, 'cada uno tiene sus propios 4');

select set_config('request.jwt.claims', '', true);
select throws_ok(
  $$select public.set_indicator_favorite('estacionamientos:reservas', true)$$,
  '42501', null, 'sin sesión no se marca nada'
);

select * from finish();
rollback;
