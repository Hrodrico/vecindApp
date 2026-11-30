@AGENTS.md

# CLAUDE.md

Este archivo orienta a Claude Code (claude.ai/code) al trabajar con el código de este repositorio.

Guía para trabajar en este repositorio y en los proyectos clonados desde él.

## Qué es este repo

`business-web-starter` es la **versión inicial** de sitios y apps para negocios (construcción, barbería, mecánica, fletes, e-commerce…). Cada cliente se crea con "Use this template" en un repo propio y evoluciona por separado: no hay sincronización automática con la base.

Antes de cambiar algo, identifica en cuál de los dos contextos estás:

- **Base** (`business-web-starter`): solo cambios genéricos que sirvan a cualquier rubro. Nada específico de un cliente en componentes, `lib/` ni `types/`. Los negocios de `src/sites/` son demos para validar la base.
- **Clon de cliente** (ej: `noua-construccion-web`): se puede extender libremente (login, base de datos, nuevas rutas), pero respetando la arquitectura de abajo para que el proyecto siga siendo mantenible.

## Stack y comandos

Next.js 16 (App Router, `cacheComponents` + `partialPrefetching`), React 19, TypeScript estricto, Tailwind CSS 4, despliegue en Vercel. **Node 24 LTS obligatorio** (`nvm use`).

- **Versión de Node:** la fija `engines.node` (`"24.x"`) en `package.json`, que es la fuente que leen Vercel y la validación de `next.config.ts`. `.nvmrc` la replica para nvm y para el CI. `.npmrc` (`engine-strict`) hace fallar `npm install` si Node o una dependencia no la cumplen.
- **Para cambiar de versión** (ej: a 26 cuando Vercel la soporte; hoy solo ofrece 22.x y 24.x): actualiza `engines.node`, `.nvmrc` y `@types/node` al mismo major, y luego `npm install` + verificación completa.
- **TypeScript fijado en `~6.0`** (no `^`): `typescript-eslint`, incluido en `eslint-config-next`, solo soporta `< 6.1`. TypeScript 7 (compilador nativo en Go) no expone la API de JS y rompe el lint. Subir solo cuando `typescript-eslint` lo soporte.
- **ESLint 10:** `npm install` muestra 3 avisos `ERESOLVE overriding peer dependency` porque `eslint-plugin-react`, `eslint-plugin-jsx-a11y` y `eslint-plugin-import` aún no declaran ESLint 10. Son esperados: sus reglas se verificaron y funcionan. Desaparecen cuando esos plugins actualicen su rango.

```bash
npm run dev                      # sitio por defecto
SITE_ID=barbershop npm run dev   # otro negocio de src/sites
npm run lint
npm test                         # unitarios (Vitest)
npx vitest run src/lib/contact.test.ts   # un solo archivo (o: npx vitest run -t "nombre del test")
npm run test:watch
npm run test:e2e                 # E2E (Playwright): hace build + start en el puerto 3100
npm run build                    # verificación obligatoria antes de cerrar una tarea
```

Toda tarea termina con `npm run lint`, `npm test` y `npm run build` sin errores (y `npm run test:e2e` si toca rutas, layouts o páginas). En la base, ejecuta además `SITE_ID=barbershop npm run build` y `SITE_ID=barbershop npm run test:e2e` para confirmar que el cambio no depende de un negocio. La primera vez, `npx playwright install chromium`.

### Tests

- **Unitarios junto al archivo:** `Rating.tsx` → `Rating.test.tsx` en la misma carpeta (Vitest + Testing Library, jsdom). Si se borra o copia un componente, su test va con él. Cubren `lib/`, componentes síncronos y el contenido.
- **E2E en `e2e/`:** Playwright contra el build de producción, en móvil (Pixel 7) y escritorio. Los Server Components `async` (páginas que llaman a `lib/data.ts`) solo se prueban aquí: Vitest no los soporta.
- **Sin depender de clases CSS:** verificar con roles, textos accesibles, `aria-*` o atributos `data-*`, nunca con clases de Tailwind; así un cambio visual no rompe tests.
- **Agnósticos al negocio:** nunca escribir textos de un negocio en un test. Los E2E leen la config activa desde `e2e/site.ts` y `data.test.ts` deriva sus aserciones de `activeSite.content`; así pasan con cualquier `SITE_ID` y en cualquier clon.
- **`src/sites/sites.test.ts`** valida el contenido de **todos** los negocios registrados (slugs únicos y aptos para URL, fechas ISO, ratings 1–5, reseñas enlazadas a trabajos existentes, `alt` no vacío, imágenes y logos locales que existen en `public/` y tienen vista previa generada, fotos de trabajos en `/images/projects/<año>/<slug>/`, colores hex y contraste WCAG AA de los pares texto/fondo en `theme` y `themeDark`). Es la red de seguridad al editar `config.ts`/`content.ts` de un cliente.
- **CI:** `.github/workflows/ci.yml` (GitHub Actions) corre lint + unitarios una vez, build + E2E por cada negocio de la matriz `site` y un job final `CI completo` que falla si algún job anterior falló o se omitió. La protección de `main` está versionada en `.github/rulesets/main.json` (el template copia el archivo, no la regla: se importa en cada repo en GitHub → Settings → Rules → Rulesets → Import a ruleset) y exige solo `Lint y tests unitarios` y `CI completo`, nombres que no cambian con la matriz: no renombrar esos jobs. Al agregar o quitar un negocio en `src/sites/`, actualiza la matriz. Con `CI=true`, Playwright no compila: usa el build del paso previo. Vercel no corre tests.
- Un trabajo inexistente (`/trabajos/<slug>`) responde 200 en la primera visita por el streaming de Cache Components; Next.js renderiza not-found e inyecta `noindex`. Es el comportamiento documentado; el E2E verifica eso y no el código HTTP.

## Arquitectura

```text
src/app/            Rutas, layouts, metadatos. Único lugar que importa config y datos.
  (site)/           Sitio público. Futuras áreas: (auth)/, (dashboard)/ con su layout.
src/components/
  layout/           Header, Footer, MobileMenu, Container
  sections/         Bloques de página (Hero, Services, Projects, Reviews, Contact…)
  ui/               Piezas pequeñas (ButtonLink, Media, Rating, SocialLinks, icons)
src/lib/
  data.ts           Capa de acceso a datos: única puerta al contenido
  site.ts           Config del negocio activo
  contact.ts, navigation.ts, theme.ts, format.ts
src/sites/<id>/     config.ts (SiteConfig) + content.ts (SiteContent) por negocio
src/types/          Contratos: site.ts (configuración), content.ts (contenido)
```

### Flujos que cruzan archivos

- **Negocio activo:** `src/sites/index.ts` registra los negocios y resuelve `SITE_ID` (o `DEFAULT_SITE`) al cargar el módulo; un `SITE_ID` inexistente lanza error. `lib/site.ts` expone su `config` y `lib/data.ts` su `content`. Agregar un negocio = carpeta nueva + entrada en el objeto `sites`.
- **Tema:** `config.theme` (y `config.themeDark`, si existe) → `themeToCssVars()` (`lib/theme.ts`) los aplica como variables `--brand-*` y `--brand-dark-*` en el `<html>` del layout raíz → `globals.css` elige la paleta activa en `--palette-*` (la oscura con la clase `.dark`) y la mapea a tokens de Tailwind (`--color-primary`, etc.) con `@theme inline`. Un color nuevo requiere tocar `ThemeColors`, `theme.ts`, los dos bloques `--palette-*` de `globals.css` y cada `config.ts`.
- **Modo oscuro:** solo si el negocio define `themeDark`. El script `themeInitScript` (`next/script` con `beforeInteractive` en el layout raíz) pone `.dark` antes de pintar según la elección guardada en `localStorage` o la preferencia del sistema; `ThemeToggle` (sol/luna en el header) la cambia. Ajustes puntuales con la variante `dark:` y siempre con tokens (ej. `dark:bg-surface`).
- **Vista previa de imágenes:** `scripts/generate-image-placeholders.mjs` (`predev`/`prebuild`, usa `sharp`) genera `src/generated/image-placeholders.json` desde `public/images`; `withPlaceholders()` (`lib/images.ts`) lo aplica al contenido en `lib/data.ts` como `blurDataURL`, y `Media` lo usa con `placeholder="blur"`. El JSON se versiona; regenerarlo al agregar fotos.
- **Carrusel y galería:** `hero.images` con más de una imagen usa `ImageCarousel`; la galería de cada trabajo, `ImageGallery`; las reseñas, `CardCarousel` (páginas de 1, 4 o 6 tarjetas según el ancho; el home pide `getReviews({ latest })`). Comparten el gesto de `lib/swipe.ts` + `useSwipeTrack` y respetan `prefers-reduced-motion`.
- **Reservas en línea (opcional):** `config.contact.booking` (agenda externa, ej: AgendaPro) convierte el CTA del header (visible también en móvil) y un botón de contacto en enlaces a `booking.url`. Con `embed`, `BookingDialog` (montado en `(site)/layout.tsx`) intercepta los clics a esa URL o a la de un profesional de `booking.professionals` y la abre en un `<dialog>` con iframe; sin JavaScript, o con Ctrl/⌘ + clic, se abre en otra pestaña. `next.config.ts` agrega el dominio de la agenda a `frame-src` de la CSP. Cualquier `href` externo (hero, contenido) que apunte a la agenda también abre el pop-up.
- **Footer:** `branding.footer` elige el fondo: `"primary"` (por defecto, bloque de color de marca, para temas claros) o `"surface"` (neutro, para temas oscuros cuyo primary es el color de las acciones). Correo, teléfono y dirección son enlaces (`mailto:`, `tel:`, `mapUrl`).
- **Movimiento:** estados `active:` en todo lo tocable (`TouchActiveStates` los habilita en iOS), borde del header según scroll (`.material-bar`), diálogos con fundido (`.modal-dialog`) y menú móvil animado que se cierra con Esc, al tocar fuera o al hacer scroll. Todo respeta `prefers-reduced-motion`.

### Reglas que no se rompen

1. **Componentes agnósticos al negocio.** Los componentes reciben todo por props y nunca importan `@/lib/site`, `@/lib/data` ni `@/sites`. El cableado se hace en `src/app/`.
2. **Contenido solo vía `src/lib/data.ts`.** Páginas y metadatos llaman a `getServices()`, `getProjects()`, `getReviews()`, etc. Para pasar a base de datos o CMS se reescribe el cuerpo de esas funciones manteniendo la firma (o se agregan nuevas), no se lee la base de datos desde componentes.
3. **Una sola fuente por dato.** Identidad, contacto, colores, SEO, secciones activas y etiquetas viven en `config.ts`; textos e items en `content.ts`. No duplicar entre ambos ni escribir textos de negocio en componentes.
4. **Vocabulario genérico en código, etiquetas en config.** En código: `projects`, `services`, `reviews`. Lo visible sale de `config.labels` ("Obras realizadas", "Nuestros cortes").
5. **Colores por tokens.** Usa las clases del tema (`bg-primary`, `text-primary-foreground`, `bg-accent`, `bg-surface`, `text-muted`, `border-border`, `bg-background`, `text-foreground`). Nunca colores hex ni paletas de Tailwind fijas (`bg-gray-100`) en componentes; un tema oscuro (barbería) y uno claro (construcción) deben verse bien con el mismo componente.
6. **Tipos primero.** Un campo nuevo se agrega en `src/types/` antes de usarlo; si es obligatorio, actualiza todos los negocios de `src/sites/`.
7. **Reutilizar antes de crear, solo código vigente.** Antes de crear un componente, util o icono, buscar en `components/ui/`, `components/sections/`, `components/ui/icons.tsx` y `lib/`. Reutilizar solo lo que está en uso por rutas activas y no es una versión antigua de algo que ya tiene reemplazo.
8. **Estilos sin forzar.** Sin `!important` ni el modificador `!` de Tailwind: si una clase no aplica, resolverlo con el orden, la composición de props o la especificidad. No crear alias de tokens (`--mi-azul: var(--color-primary)`) ni clases con `@apply` para un solo componente; un estilo compartido solo se justifica si se repite en varios componentes y no existe ya como token o componente. Sin Sass/SCSS: Tailwind 4 no está pensado para preprocesadores; para CSS que no cabe en clases (keyframes, selectores complejos) usar un `.module.css` junto al componente con las `var(--…)` del tema.
9. **Componente de referencia.** Para un componente nuevo, seguir el patrón de `components/sections/ProjectsSection.tsx` + `ProjectCard.tsx` y sus tests (props tipadas, tokens del tema, `Media`, test junto al archivo).

## Next.js 16: particularidades de este proyecto

Esta versión difiere de lo que suele conocerse de Next.js; consulta `node_modules/next/dist/docs/` ante cualquier duda (ver AGENTS.md).

- **Cache Components está activo.** Las funciones de `lib/data.ts` usan `"use cache"`. Valores inestables (`new Date()`, `Math.random()`) en render requieren `"use cache"` + `cacheLife`, `await connection()` o un componente cliente (ver `getCurrentYear` en `src/app/(site)/layout.tsx`).
- **No usar** `export const dynamic`, `revalidate`, `dynamicParams`, `fetchCache` ni `runtime`: no existen con Cache Components.
- **Rutas dinámicas:** `generateStaticParams` debe devolver al menos un parámetro (ver el placeholder en `trabajos/[slug]/page.tsx`). `params` es una Promise: `const { slug } = await props.params`.
- **Tipos de rutas globales:** `PageProps<"/ruta/[param]">` y `LayoutProps<"/">` no se importan; se generan con `next dev`, `next build` o `next typegen`.
- **Datos por usuario (login):** leer `cookies()`/`headers()` fuera de los scopes con `"use cache"` y pasar los valores como argumento; envolver lo dinámico en `<Suspense>`. Revisar `02-guides/authentication-with-cache-components.md` en la doc local.
- **Server Components por defecto.** `"use client"` solo para interactividad (ej: `MobileMenu`), lo más abajo posible en el árbol.

## Cómo escalar en un clon

| Necesidad | Cómo hacerlo |
| --- | --- |
| Quitar demos | Borrar carpetas sobrantes de `src/sites/`, dejar un solo negocio en `src/sites/index.ts`, ajustar `DEFAULT_SITE` y dejar solo ese sitio en la matriz `site` de `.github/workflows/ci.yml`. Regenerar el grafo con `graphify update .` (o borrar `graphify-out/` si no se usa). Configurar en GitHub la protección de `main` (ver README → Integración continua). |
| Nueva sección del home | Tipo en `types/content.ts` → contenido en `content.ts` → getter en `lib/data.ts` → componente en `components/sections/` (props, sin config) → clave en `SectionKey`, `sections` y `labels` → render condicional en `(site)/page.tsx` → navegación en `lib/navigation.ts`. |
| Nueva página pública | `src/app/(site)/<ruta>/page.tsx` con `metadata` (title + `alternates.canonical`) y agregarla a `sitemap.ts`. |
| Login / panel | Grupos `src/app/(auth)/` y `src/app/(dashboard)/` con layout propio; protección de rutas en `src/proxy.ts` (reemplaza a middleware en Next 16). El sitio público no debe depender de la sesión. |
| Base de datos / CMS | Cliente en `src/lib/db.ts` (o similar), reescribir getters de `lib/data.ts`, `cacheTag` + `revalidateTag` al mutar. Los tipos de `types/content.ts` siguen siendo el contrato de la UI. |
| Formularios | Server Actions con validación en servidor (ej: zod) y respuesta accesible; nunca confiar en validación solo del cliente. |
| E-commerce / catálogo | Ruta `(site)/productos/` siguiendo el patrón de `trabajos/` (listado + `[slug]` + `generateStaticParams`). |
| Imágenes remotas | Configurar `images.remotePatterns` en `next.config.ts` y agregar el dominio a `img-src` de la CSP. |
| Recurso externo (script, iframe, API) | Agregar el dominio a la directiva de `contentSecurityPolicy` en `next.config.ts` (CSP estática, sin nonces, para no perder el prerender). |

Si una mejora hecha en un clon es genérica (sirve a cualquier rubro), anótala para portarla manualmente a la base.

## Variables de entorno y secretos

- Documentar cada variable en `.env.example` (sí se versiona; `.env*` está ignorado salvo ese archivo).
- Nunca commitear secretos. Variables expuestas al cliente solo con prefijo `NEXT_PUBLIC_` y solo si son públicas por naturaleza.
- `SITE_ID` solo tiene sentido en la base; en un clon puede eliminarse.

## Calidad mínima

- **Accesibilidad:** HTML semántico, `alt` descriptivo en imágenes informativas, `aria-label` en botones de solo icono, foco visible, navegación por teclado, contraste suficiente con los colores del tema.
- **Responsive / mobile-first:** revisar en móvil antes que en escritorio.
- **Imágenes:** siempre vía `next/image` (componente `Media`), con `sizes` correcto; `priority` solo en la imagen principal visible al cargar.
- **SEO:** cada página con título propio y canonical; `site.url` con el dominio real antes de publicar.
- **Contenido:** no publicar datos de ejemplo (`example.com`, `+56 9 0000 0000`, reseñas inventadas) como si fueran reales.

## Convenciones de código

- TypeScript estricto, sin `any`. Tipos de dominio en `src/types/`, props tipadas con `type Props`.
- Exports nombrados para componentes (`export function HeroSection`); `export default` solo donde Next.js lo exige (pages, layouts, robots, sitemap).
- Alias `@/` para imports desde `src/`.
- **Idioma:** el código va en inglés (identificadores, archivos, carpetas, ids de `src/sites/`). En español: lo que ve el cliente final (textos de UI, contenido, metadatos SEO, URL públicas como `/trabajos` y anclas como `#servicios`) y lo dirigido a desarrolladores (comentarios, mensajes de error, logs y documentación).
- **Comentarios:** breves y solo cuando explican el porqué o el negocio detrás del código. No se comenta qué hace el código.
  - Siempre con la sintaxis de [Better Comments](https://marketplace.visualstudio.com/items?itemName=aaron-bond.better-comments): `// *` destacado, `// !` alerta, `// ?` duda, `// TODO` pendiente. En JSX: `{/* * … */}`; en CSS: `/* * … */`.
  - Si ocupa más de una línea va en bloque `/** … */`, con el tag en cada línea:
    ```ts
    /**
     * ! Next.js renderiza not-found en streaming: la primera visita responde 200
     * ! aunque el trabajo no exista, por eso se verifica el noindex y no el código HTTP.
     */
    ```
  - Los comentarios existentes se migran a esta sintaxis solo cuando se toca ese archivo.
- **Dependencias:** agregar o quitar solo con `npm install <paquete>` / `npm uninstall <paquete>`, sin editar `package.json` a mano, para que `package-lock.json` quede consistente.
- Commits pequeños y descriptivos; no commitear sin que `npm run build` pase.
- **Mensajes de commit con [Conventional Commits](https://www.conventionalcommits.org/es/):** `<type>(<scope opcional>): <qué se hizo>`. El `type` va en inglés y en minúscula; la descripción, en español, en presente o imperativo, sin punto final y en menos de 72 caracteres. Si hace falta más detalle, va en el cuerpo, separado por una línea en blanco.
  - Tipos: `feat` (funcionalidad nueva), `fix` (corrección), `style` (cambios visuales o de formato sin cambiar la lógica), `refactor`, `perf`, `test`, `docs`, `build` (dependencias, Next.js, Node), `ci` (GitHub Actions, rulesets) y `chore` (mantención, contenido, imágenes).
  - Scope opcional: el área tocada, por ejemplo `header`, `footer`, `hero`, `trabajos`, `contenido`, `e2e`.
  - Ejemplos: `feat(tema): agrega modo oscuro con botón sol/luna`, `fix(galeria): bloquea el scroll de la página con el visor abierto`.
  - Un cambio que rompe compatibilidad lleva `!` tras el tipo (`feat!: …`) y un pie `BREAKING CHANGE: …`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- If the graph does not match the code (e.g. a client clone whose graph still describes the base, or the guard reports stale files), run `graphify update .` before relying on it.
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
