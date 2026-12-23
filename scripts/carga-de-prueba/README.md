# Carga de prueba

Llena **Supabase local** con 3 meses (o un año) de uso de un condominio de 88 casas y mide la app con varias personas navegando a la vez. Sirve para ver cómo responde con un volumen real antes de salir a producción, y para repetir la medición después de un cambio grande.

Nunca corre contra el proyecto remoto: `datos.sql` se niega si encuentra un correo que no termine en `.invalid`, y los scripts de Node solo aceptan la API de `127.0.0.1`.

## Qué carga

Parte del seed y completa hasta 88 casas, con 2 o 3 personas cada una (unas 210). En 90 días agrega:

| Dato                         | Cantidad aproximada                                     |
| ---------------------------- | ------------------------------------------------------- |
| Reservas de estacionamientos | 540 (algunas canceladas y algunas de los próximos días) |
| Visitas                      | 3150 (35 al día; algunas de hoy siguen dentro)          |
| Visitas frecuentes           | 176                                                     |
| Encomiendas                  | 2000 (22 al día), con su aviso en la campana            |
| Muro                         | 30 publicaciones con fotos, me gusta y comentarios      |
| Solicitudes de mantención    | 70, en todos los estados                                |
| Avisos                       | 80, con 9000 lecturas                                   |
| Libro de novedades           | 720 anotaciones (un reclamo de cada diez)               |
| Censo de mascotas            | 70, con una o dos fotos                                 |
| Turnos de conserjería        | 6 conserjes, turnos de 12 horas                         |

Las fotos son una imagen de muestra con el tamaño y el peso de las que comprime la app (unas 2100 entre fotos y miniaturas). Las notificaciones y la auditoría las crean los mismos triggers de la base. Al final se recalculan los indicadores.

## Cómo se usa

```bash
supabase db reset                         # parte del seed (borra los datos locales)
sed "s/'carga.confirmar', 'no'/'carga.confirmar', 'si'/" scripts/carga-de-prueba/datos.sql \
  | docker exec -i supabase_db_comunitara psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q
node scripts/carga-de-prueba/fotos.mjs    # sube las fotos de muestra a Storage local
node scripts/carga-de-prueba/carga.mjs    # 30 personas, 3 minutos (--usuarios, --minutos, --puerto, --sin-build)
npm run dev:local                         # para recorrer la app a mano con esos datos
```

**Un año de uso:** en el `sed`, cambiar también los días: `s/'carga.dias', '90'/'carga.dias', '365'/` (las cantidades de la tabla crecen en proporción; la base queda en unos 100 MB y unas 8000 fotos). Para entrar a mano, cualquier correo `carga<n>@demo.invalid` o las personas del seed; el código llega a Mailpit (http://127.0.0.1:54324).

`carga.mjs` compila la app contra Supabase local (como `npm run test:e2e:supabase`), la levanta en el puerto 3102, inicia sesión con cada persona (la caseta, la administración, el comité y vecinos al azar) y las pone a navegar lo que usa cada perfil, con 2 a 8 segundos entre una página y otra. El informe queda en `test-results/carga-informe.md`: el tiempo de cada página (primer byte y final del streaming, mediana, p95 y máximo) y las 15 consultas con más tiempo total en la base (`pg_stat_statements`).

## Qué no mide

Corre todo en el mismo computador: no cuenta la red entre el navegador, Vercel y Supabase. En producción, cada consulta suma el viaje de Vercel a Supabase, así que importa más **cuántas consultas** hace una página que lo que tarda cada una. Para medir eso, la misma prueba se puede correr contra un staging.
