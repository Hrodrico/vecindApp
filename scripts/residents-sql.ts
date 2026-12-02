/**
 * Genera `private/<SITE_ID>/residents.sql` desde `private/<SITE_ID>/residents.json` (formato
 * `ResidentsImport` en src/types/content.ts): la carga inicial de viviendas, estacionamientos,
 * personas, sus viviendas y patentes en el proyecto remoto de Supabase.
 *
 * * Uso: `SITE_ID=<id> npm run db:residents`, revisar los avisos y pegar el archivo en el SQL Editor.
 * * Antes: el condominio creado (`private/<id>/community.sql`).
 * ! El .json y el .sql tienen datos reales: quedan en private/ (ignorado por git) y nunca van al repo.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildResidentsSql } from "../src/sites/residents-sql.ts";
import type { ResidentsImport } from "../src/types/content.ts";
import type { SiteConfig } from "../src/types/site.ts";

const siteId = process.env.SITE_ID;
if (!siteId || !/^[a-z0-9-]+$/.test(siteId)) {
  console.error("Indica el condominio: SITE_ID=<id> npm run db:residents");
  process.exit(1);
}

const folder = join(process.cwd(), "private", siteId);
const data = JSON.parse(await readFile(join(folder, "residents.json"), "utf8")) as ResidentsImport;
if (!Array.isArray(data.units) || !Array.isArray(data.people)) {
  console.error("residents.json debe tener units y people (ver ResidentsImport en src/types/content.ts).");
  process.exit(1);
}
// * Los estacionamientos salen de la config del condominio, la misma fuente que usa la app.
const { config } = (await import(`../src/sites/${siteId}/config.ts`)) as { config: SiteConfig };

const { sql, warnings, stats } = buildResidentsSql(siteId, data, config.parking.spots);
const output = join(folder, "residents.sql");
await writeFile(output, ["begin;", sql, "commit;", ""].join("\n"));

for (const warning of warnings) console.warn(`! ${warning}`);
console.log(
  [
    `Listo: ${output}`,
    `${stats.units} viviendas, ${stats.spots} estacionamientos, ${stats.people} personas (${stats.withEmail} con correo, pueden ingresar),`,
    `${stats.memberships} relaciones con viviendas y ${stats.vehicles} patentes. ${warnings.length} avisos.`,
    "Revisa los avisos y pégalo en el SQL Editor del proyecto de Supabase.",
  ].join("\n"),
);
