# vecindApp

App privada para los residentes de un condominio: estacionamientos de visitas hoy y, módulo a módulo, muro de noticias, eventos y mantención. Mobile-first, instalable en el celular (PWA) y desplegada en **Vercel**. Primer condominio: **Santa Herminia IV**.

> Nació del template `business-web-starter` (Next.js 16 + Tailwind 4), del que conserva el tema por configuración, los tests y el CI.

## Estado

| Módulo | Estado |
| --- | --- |
| Base: navegación móvil, modo claro/oscuro, PWA | ✅ |
| Estacionamientos de visitas | ✅ en modo demo (datos en memoria) |
| Perfiles y administración: encender o apagar módulos | ✅ en modo demo |
| Comunidad: contactos, cuenta del condominio, documentos | ✅ (datos reales solo en local, ver abajo) |
| Login con correos habilitados (Supabase Auth) | Pendiente |
| Base de datos (Supabase Postgres) | Pendiente |
| Muro: noticias, fotos, me gusta, comentarios moderados | Pendiente |
| Eventos | Pendiente |
| Mantención y proyectos | Pendiente |

## Reglas de estacionamientos

Se configuran por condominio en `src/sites/<id>/config.ts` → `parking`:

| Regla | Santa Herminia IV |
| --- | --- |
| Estacionamientos | 13 (1 y 2 para personas con discapacidad) |
| Duración máxima por reserva | 8 h |
| Reservas vigentes por **vivienda** (no por persona) | 4 |
| Anticipación máxima | 7 días |
| Bloques | 30 min |

Los estacionamientos para personas con discapacidad los puede reservar cualquiera si acepta mover su vehículo cuando llegue alguien que lo necesite.

## Desarrollo local

Requiere **Node.js 24** (`nvm use`).

```bash
npm install
npm run dev        # http://localhost:3000, en modo demo
npm run lint
npm test           # unitarios (Vitest)
npm run test:e2e   # E2E (Playwright, móvil y escritorio) contra el build
npm run build
```

### Datos reales de la comunidad

El repo es público: los contactos del comité, la administración y la cuenta del condominio **no se versionan**. Se guardan en `private/<SITE_ID>/directory.json` (ignorado por git, con la forma de `CommunityDirectory` en `src/types/content.ts`). Sin ese archivo, la app muestra un directorio ficticio. En producción vendrán de Supabase.

### Modo demo

Mientras no exista el login, la app entra directo y guarda las reservas **en memoria** (se pierden al reiniciar). En el header, el panel **Demo** cambia la vivienda y el perfil con que navegas, para probar los límites por vivienda y los permisos.

| Perfil | Quién es | Qué puede hacer hoy |
| --- | --- | --- |
| Vecino | Residente | Reservar y cancelar las reservas de su vivienda |
| Comité | Super usuario de la comunidad | Lo del vecino + encender o apagar módulos en **Administración** |
| Conserjería | Personal de conserjería (sin vivienda) | Ver la **Ocupación de estacionamientos**: quién ocupa cada uno y las reservas de hoy y próximas |
| Administración | Administración del condominio | Lo del comité + ver todas las reservas |
| Super administrador | Quien mantiene la app | Todo |

- En `npm run dev` está siempre activo.
- En un build de producción solo con `DEMO_MODE=true` (E2E y vistas previas). Sin él, la app redirige a `/ingresar`.
- **Nunca** activarlo en el sitio real de los vecinos.

## Otro condominio

1. Copia `src/sites/santa-herminia-iv/` a `src/sites/<id>/` y ajusta nombre, colores, estacionamientos y reglas.
2. Regístralo en `src/sites/index.ts` y en la matriz `site` de `.github/workflows/ci.yml`.
3. Despliega con `SITE_ID=<id>`.

`src/sites/sites.test.ts` valida cada configuración (contraste de colores WCAG AA, zona horaria, reglas, etc.).

## Arquitectura

Ver [docs/arquitectura.md](docs/arquitectura.md): estructura de carpetas, flujos entre archivos y reglas del proyecto.
