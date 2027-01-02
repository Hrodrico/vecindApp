import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type TestProjectInlineConfiguration } from "vitest/config";

/** Tests de una carpeta de componentes (o de cualquier carpeta). */
const dir = (path: string) => `src/${path}/**/*.test.{ts,tsx}`;
/** Test de una regla de `src/lib/`. */
const lib = (name: string) => `src/lib/${name}.test.ts`;
/** Test de `src/sites/` (configuración y carga de una comunidad). */
const sites = (name: string) => `src/sites/${name}.test.ts`;

type Group = "modulo" | "gestion" | "transversal";

/** Color de la etiqueta en la consola según el grupo. */
const colors = { modulo: "cyan", gestion: "magenta", transversal: "yellow" } as const;

/**
 * * Cada test pertenece a un proyecto con su etiqueta (`|modulo:visitas| src/lib/visitors.test.ts`), para
 * * saber de dónde viene al correr `npm test`. Se corre una parte con `npx vitest run --project "modulo:*"`.
 * * - modulo: lo que ve la gente, con sus reglas (lib) y sus componentes juntos.
 * * - gestion: lo que maneja la administración (vecinos, equipo, auditoría, plazos, módulos).
 * * - transversal: lo que usan todos (ui, acceso, datos y validaciones, configuración de la comunidad).
 * ! Un test nuevo va en su proyecto: si no calza en ninguno, aparece como "sin-categoria".
 */
const projects: Record<`${Group}:${string}`, string[]> = {
  "modulo:estacionamientos": [lib("parking"), lib("work-permits"), dir("components/parking")],
  "modulo:visitas": [
    lib("visitors"),
    lib("visitor-passes"),
    lib("frequent-visitors"),
    lib("id-card"),
    dir("components/visitors"),
  ],
  "modulo:encomiendas": [lib("parcels"), dir("components/parcels")],
  "modulo:muro": [lib("wall"), dir("components/wall")],
  "modulo:solicitudes": [
    lib("maintenance"),
    lib("certificates"),
    lib("certificate-pdf"),
    lib("certificate-symbol"),
    dir("components/maintenance"),
    dir("components/requests"),
  ],
  "modulo:comunidad": [
    lib("directory"),
    lib("committee"),
    sites("directory-sql"),
    dir("components/community"),
    dir("components/directory"),
  ],
  "modulo:mascotas": [
    lib("pets"),
    lib("pet-notices"),
    lib("pet-removals"),
    lib("pet-reports"),
    sites("pets-import"),
    dir("components/pets"),
    "src/app/(app)/mascotas/view.test.ts",
  ],
  "modulo:avisos": [lib("announcements"), dir("components/announcements"), "src/app/(app)/avisos/view.test.ts"],
  "modulo:libro": [lib("logbook"), dir("components/logbook")],
  "modulo:indicadores": [
    lib("indicators"),
    lib("assembly-pdf"),
    dir("components/indicators"),
    "src/app/(app)/indicadores/view.test.ts",
  ],
  "modulo:conserjeria": [
    lib("concierges"),
    lib("concierge-shifts"),
    lib("concierge-card-pdf"),
    lib("replacement"),
    lib("concierge-passkeys"),
    lib("booth-terms"),
    dir("components/concierge"),
    "src/app/(app)/turno/next.test.ts",
    "src/app/(app)/conserjes/view.test.ts",
    "src/app/(app)/administracion/conserjes/view.test.ts",
    "src/app/(app)/administracion/conserjes/turnos/view.test.ts",
  ],
  "modulo:notificaciones": [
    lib("app-notifications"),
    lib("notifications"),
    lib("push"),
    lib("push-send"),
    dir("components/notifications"),
    dir("components/push"),
    dir("app/api/push"),
  ],
  "modulo:mantencion-app": [lib("downtime"), dir("components/downtime")],
  "gestion:administracion": [
    lib("residents"),
    lib("staff"),
    lib("audit"),
    lib("retention"),
    lib("privacy"),
    lib("features"),
    lib("cloud-usage"),
    sites("residents-sql"),
    dir("components/admin"),
    dir("components/residents"),
    dir("components/staff"),
    dir("components/audit"),
    dir("components/privacy"),
  ],
  "transversal:acceso": [
    lib("roles"),
    lib("auth"),
    lib("webauthn"),
    lib("session"),
    dir("app/salir"),
    dir("components/auth"),
    dir("components/security"),
    dir("components/profile"),
  ],
  "transversal:ui": [
    dir("components/ui"),
    dir("components/layout"),
    dir("components/brand"),
    dir("components/guide"),
    lib("navigation"),
    lib("collapsible-panels"),
    lib("swipe"),
    lib("theme"),
    lib("images"),
    lib("qr"),
    lib("image-compress"),
    lib("photos"),
    lib("pagination"),
    lib("search"),
    lib("rich-text"),
    lib("site-name"),
    lib("guide"),
    lib("guide-pdf"),
    lib("brand"),
    lib("product"),
  ],
  "transversal:datos": [
    lib("data"),
    lib("photo-purge"),
    "src/lib/providers/**/*.test.ts",
    lib("datetime"),
    lib("contact"),
    lib("rut"),
    lib("plate"),
    lib("form-schemas"),
    lib("history"),
  ],
  "transversal:comunidad-config": [sites("sites"), sites("seed"), sites("cleanup-sql")],
};

const include = ["src/**/*.test.{ts,tsx}"];

const grouped: TestProjectInlineConfiguration[] = Object.entries(projects).map(([name, files]) => ({
  extends: true,
  test: { name: { label: name, color: colors[name.split(":")[0] as Group] }, include: files },
}));

// * Lo que no está en ningún proyecto igual corre, con una etiqueta que lo delata.
const uncategorized: TestProjectInlineConfiguration = {
  extends: true,
  test: { name: { label: "sin-categoria", color: "red" }, include, exclude: Object.values(projects).flat() },
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    // * "server-only" falla fuera de un Server Component: en los tests se usa su versión vacía, la que Next.js da al servidor.
    alias: {
      "server-only": fileURLToPath(new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    // * Un jsdom por worker en vez de uno por archivo (128): cada archivo sigue aislado en su propio contexto.
    pool: "vmThreads",
    setupFiles: ["./vitest.setup.ts"],
    // ! Sin `include` aquí: con `extends: true` se sumaría al de cada proyecto y todos correrían todo.
    projects: [...grouped, uncategorized],
  },
});
