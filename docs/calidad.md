# Calidad y convenciones

Parte de la [documentación de arquitectura](arquitectura.md). Accesibilidad, botones, diseño de pantallas y estilo del código.

## Calidad mínima

- **Accesibilidad:** HTML semántico, `alt` descriptivo en imágenes informativas, `aria-label` en botones de solo icono, foco visible, navegación por teclado, contraste suficiente con los colores del tema.
- **Alto contraste:** el sistema reemplaza los colores e iguala los fondos, así que lo que se distingue solo por su fondo desaparece. Necesita un borde o un color de sistema (`forced-colors:`), como los bloques de `ui/Skeleton.tsx`. La opción elegida de un grupo de tarjetas (`label` con su `input` en `sr-only`) ya lo tiene: borde grueso en `globals.css`.
- **Bordes de lo que se toca:** campos, buscadores, filtros, interruptores y botones secundarios usan `border-control`, que llega a 3:1 contra el fondo en los dos modos (lo revisa `sites.test.ts` con los colores del condominio). `border-border` es solo para enmarcar tarjetas y separar.
- **Etiquetas de estado** (`badgeClass()` y `badgeTone` en `components/ui/badge-styles.ts`): `warning` para lo que espera a alguien o se atrasó ("Abierta", "Atrasada", pendiente de aprobar) y `neutral` para lo que solo describe ("Arrendada", la etiqueta del muro). Un color, un significado.
- **Letra grande del teléfono:** la app sigue el tamaño de letra del sistema (`text-scale` en el layout raíz; por ahora Chrome y Edge) y al 200 % nada se sale de la pantalla (algunas palabras muy largas se cortan). El texto crece todo lo pedido y el espaciado solo hasta 125 % (`--spacing` en `globals.css`), así que el interlineado fijo va en rem (`leading-[1.5rem]`, no `leading-6`). Para probar: `html { font-size: 200% }` en las herramientas del navegador, a 412 px de ancho; revisar también que las palabras no se corten en columnas angostas, no solo que nada se salga.
- **Volver:** `BackLink` va dentro del `<header>`, con el título a `mt-2`. Con artículo, `to="el muro"` se lee "Volver al muro".
- **Botones en computador:** todo lo que se toca muestra la mano (regla de `globals.css`: Tailwind 4 deja la flecha en los botones) y se mueve: al pasar el mouse sube un poco con sombra y al hacer clic se hunde (`not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:scale-[0.97]`, sin movimiento con "reducir movimiento"); los principales pasan al color de acento (`hover:bg-accent hover:text-accent-foreground`), los de borde toman borde y fondo de acento (`hover:border-accent hover:bg-accent/15`) y los de peligro invierten sus colores: el de borde rojo pasa a rojo relleno con letras blancas y el rojo relleno (`dangerSolid`, para confirmar algo que deja a todos fuera, ej: encender el modo mantención) a fondo claro con letras rojas.

  Las clases salen de `buttonClass("primary" | "secondary" | "danger" | "dangerSolid", "sm" | "md")` (`components/ui/button-styles.ts`), en `<button>` o `<Link>`: el principal para la acción del formulario, el secundario (con borde) para lo demás y el de peligro (borde rojo) para quitar o borrar, ej: una passkey. **"Cancelar" siempre es un botón secundario**, nunca un enlace subrayado.

  Los accesos a otras páginas del módulo que se usan de vez en cuando (Etiquetas y Próximo evento del muro; Libro de visitas frecuentes e Historial de visitas; Editar directorio en Comunidad) van bajo el título como botones secundarios con ícono (`PageTools`), no como enlaces sueltos. Los botones de solo ícono (flechas de ordenar) no se mueven. Ningún botón arma estas clases a mano: siempre `buttonClass()`, con lo propio de su lugar al lado (ej: `w-full sm:w-auto`, o `list-none` en un `<summary>`). Las opciones en tarjeta (un radio con su texto, ej: turnos o el lado de la barra) no son botones y llevan su propio estilo.

- **Responsive / mobile-first:** revisar en móvil antes que en escritorio. El ancho de una página va en la prop `width` de `Container` (`"2xl"` en formularios, `"3xl"` en lectura y detalles, por defecto `"6xl"` en listados y grillas), nunca como `max-w-*` en su `className`: con dos `max-w-*` gana la que Tailwind escribe después en el CSS.
- **Imágenes:** siempre vía `next/image` (componente `Media`), con `sizes` correcto; `priority` solo en la imagen principal visible al cargar.
- **Metadatos:** cada página con título propio y `site.url` con el dominio real antes de publicar. Sin canonical ni sitemap: la app es privada (`noindex`). Al compartir el enlace (WhatsApp, correo), la vista previa muestra el nombre, la descripción y una imagen con el símbolo y los colores del condominio (`openGraph` del layout raíz y `app/opengraph-image.tsx` con `ShareImage`).
- **Contenido:** los datos de `demo.ts` son ficticios (correos `.invalid`) y solo existen en modo demo; no publicarlos como reales.
- **Privacidad:** es una app privada de vecinos: `noindex`, sin datos personales en URLs ni logs.

## Antes de cerrar una pantalla nueva

Errores que la revisión de diseño por módulo (PR #73 a #84) encontró varias veces. Revisar cada punto al crear o cambiar una pantalla:

1. **Botones:** siempre `buttonClass()`, nunca clases armadas a mano (había 19 secundarios sin el borde visible). "Cancelar" es secundario; quitar o borrar, `danger`. En el celular, todo lo que se toca mide al menos 44 px.
2. **Ancho:** con la prop `width` de `Container`, nunca `max-w-*` en su `className` (16 páginas se veían más anchas de lo previsto). Dentro de una página, todas las secciones con el mismo ancho para que los bordes calcen; el texto largo con `max-w-prose`.
3. **Grillas:** elementos del mismo tipo en tarjetas del mismo alto y ancho cuando la grilla tiene varias columnas (estacionamientos, muro, ocupación); el detalle que no cabe se corta con "…", no agranda la tarjeta. En una sola columna (celular), cada tarjeta mide lo que trae. Si las alturas varían mucho (contactos), mosaico con `columns-2`.
4. **Filtros:** cada fila con su nombre delante ("Estado", "Dónde", "Área", "Casas"). **Hasta 4 opciones, pastillas** que bajan de línea (`flex-wrap`), nunca una fila que se desliza escondiendo opciones; las pastillas y el nombre salen de `filterChipClass()` y `filterLabelClass` (`components/ui/filter-styles.ts`). **Más de 4, lista desplegable** con `PendingSelect` (`components/ui/PendingNavigation.tsx`: navega al elegir, como `PendingLink`, y sin JavaScript es un formulario GET), ej: "Área" de la auditoría.
5. **Listas que crecen, con paginador** (`Pagination` de `components/ui/`): cuántos por página es una decisión de diseño, en `PAGE_SIZE` de `lib/pagination.ts`, nunca en la config ni en un mantenedor: **12 en grillas** (múltiplo de 2 y de 3: ninguna fila queda coja con 1, 2 o 3 columnas: muro, censo de mascotas, Vecinos, Patentes) y **20 en listas** de una columna (mantención, historiales de visitas y encomiendas, encomiendas, visitas frecuentes, certificados emitidos, notificaciones). Si la lista viene del servidor, `?pagina=` en la URL con `hrefFor`, dentro de `PendingNavigation`; si ya está en el navegador con su buscador o sus filtros, `usePagedList()` (`components/ui/usePagedList.ts`), que pagina lo encontrado y vuelve a la primera página al cambiar la búsqueda. Avisos (10) y auditoría (30) conservan los suyos. El paginador (`pageItems()`) muestra hasta 5 páginas y, desde 6, la primera, la actual y la última con "…" ("1 … 13 … 25"), para que quepa en una fila del celular; y **va justo después de la lista que pagina**: al tocar otra página, `PaginationNav` lleva la vista y el foco al inicio de esa lista (el elemento anterior), así el lector de pantalla oye la lista nueva y el foco no se pierde si la flecha tocada desaparece. Un filtro o una búsqueda nueva no mueven el foco.
6. **Lo mismo, igual en todas partes:** un elemento repetido en una lista lleva siempre lo mismo (ej: "Ver más" en todas las tarjetas del muro, no solo en las cortadas); contadores con el mismo formato ("3 me gusta · 2 comentarios").
7. **Datos de una ficha** (`<dl>`: Mi Perfil, mascota, mantención, cuenta bancaria): la etiqueta en negrita (`font-semibold`) y el dato en peso normal, igual en toda la app.
8. **Sin repetir:** no repetir lo que ya está a la vista: el título en la portada, el nombre del condominio que ya está en el header, una etiqueta que repite el botón ("Patente nueva", no "Agregar patente"), un subtítulo igual al título.
9. **Cada perfil lee textos para él:** revisar la pantalla con cada perfil que la ve. Un texto nunca le habla a quien lo menciona (a la caseta, "Conserjería lo usa para avisarte"), ni se saluda a una cuenta compartida ("Hola, Conserjería"); lo que el perfil no usa, no se muestra.
10. **El texto dice lo que la app hace:** plazos, horarios y avisos coinciden con lo que ocurre de verdad (el borrado corre una vez por semana, no "cada noche"), sobre todo lo que se informa por ley.
11. **Confirmaciones y menús:** quitar o borrar pide confirmar con `Alert` (`warning`), el botón de peligro aparte y "Cancelar" o "Mantener…" secundario. En el menú ⋮, las opciones `destructive` van en rojo y al final, separadas por una línea.
12. **Lo diario primero:** el acceso más usado arriba (Visitas primero para la caseta; "Dentro del condominio (N)" bajo el título), los ocasionales en `PageTools` y lo que no exige atención discreto.
13. **Estados según el caso:** un texto de avance o un vacío cambia según el estado ("Aún sin novedades" solo si está abierta); `EmptyState size="compact"` dentro de tarjetas y con el ícono de lo que falta.
14. **Al cambiar un texto visible**, buscar ese texto en `e2e/`, en los tests junto al componente y en la guía de uso (`lib/guide.ts`, que cita los botones; si la pantalla cambia, `npm run guide:screenshots`), y reemplazar solo ese botón o campo: un reemplazo global cambió otro botón con el mismo nombre. Si el texto visible se acorta, el nombre accesible se mantiene (`sr-only` o `aria-label`) para que los tests y el lector de pantalla lo sigan encontrando.
15. **Al guardar se nota que quedó guardado:** el formulario se cierra, vuelve a la lista o, si es un ajuste, el botón se apaga (ver "Guardar siempre se nota" en [plataforma.md](plataforma.md)).
16. **Verificar con capturas** en celular y computador (también en pantalla ancha, 1900 px) y en modo oscuro, desde cada perfil que usa la pantalla, antes de abrir el PR.

## Convenciones de código

- TypeScript estricto, sin `any`. Tipos de dominio en `src/types/`, props tipadas con `type Props`.
- Exports nombrados para componentes (`export function HeroSection`); `export default` solo donde Next.js lo exige (pages, layouts, robots, sitemap).
- Alias `@/` para imports desde `src/`.
- **Idioma:** el código va en inglés (identificadores, archivos, carpetas, ids de `src/sites/`). En español: lo que ve el cliente final (textos de UI, contenido, metadatos SEO, URL como `/estacionamientos` e `/ingresar`) y lo dirigido a desarrolladores (comentarios, mensajes de error, logs y documentación).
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
- **Formato con Prettier** (`prettier.config.mjs`): ancho 120, opciones por defecto y clases de Tailwind ordenadas solas (`prettier-plugin-tailwindcss`, que lee los tokens de `globals.css`). No se formatea a mano ni se discute el formato: `npm run format` (o el editor al guardar) y el CI lo exige con `format:check`. `eslint-config-prettier` apaga las reglas de ESLint que chocarían. Lo generado (`src/types/database.ts`, `supabase/seed.sql`) y la plantilla del correo quedan fuera (`.prettierignore`). Lo que solo existe en tu clon (archivos locales que no se versionan) va en `.prettierignore.local`, opcional y sin versionar, que `format` y `format:check` también leen. Un commit que solo reformatea va en `.git-blame-ignore-revs` (`git config blame.ignoreRevsFile .git-blame-ignore-revs`).
- Commits pequeños y descriptivos; no commitear sin que `npm run build` pase.
- **Mensajes de commit con [Conventional Commits](https://www.conventionalcommits.org/es/):** `<type>(<scope opcional>): <qué se hizo>`. El `type` va en inglés y en minúscula; la descripción, en español, en presente o imperativo, sin punto final y en menos de 72 caracteres. Si hace falta más detalle, va en el cuerpo, separado por una línea en blanco.
  - Tipos: `feat` (funcionalidad nueva), `fix` (corrección), `style` (cambios visuales o de formato sin cambiar la lógica), `refactor`, `perf`, `test`, `docs`, `build` (dependencias, Next.js, Node), `ci` (GitHub Actions, rulesets) y `chore` (mantención, contenido, imágenes).
  - Scope opcional: el área tocada, por ejemplo `header`, `navegacion`, `estacionamientos`, `pwa`, `datos`, `e2e`.
  - Ejemplos: `feat(tema): agrega modo oscuro con botón sol/luna`, `fix(galeria): bloquea el scroll de la página con el visor abierto`.
  - Un cambio que rompe compatibilidad lleva `!` tras el tipo (`feat!: …`) y un pie `BREAKING CHANGE: …`.
