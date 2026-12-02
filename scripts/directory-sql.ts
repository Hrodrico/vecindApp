/**
 * Genera `private/<SITE_ID>/directory.sql` desde `private/<SITE_ID>/directory.json`: el directorio
 * real (nombres, teléfonos, cuenta bancaria) para cargarlo en el proyecto remoto de Supabase.
 *
 * * Uso: `SITE_ID=<id> npm run db:directory` y luego pegar el archivo en el SQL Editor del proyecto
 * * (corre como postgres, sin RLS). Reemplaza el directorio que haya: se puede repetir.
 * ! El .json y el .sql tienen datos reales: quedan en private/ (ignorado por git) y nunca van al repo.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildDirectorySql } from "../src/sites/directory-sql.ts";
import type { CommunityDirectory } from "../src/types/content.ts";

const siteId = process.env.SITE_ID;
if (!siteId || !/^[a-z0-9-]+$/.test(siteId)) {
  console.error("Indica el condominio: SITE_ID=<id> npm run db:directory");
  process.exit(1);
}

const folder = join(process.cwd(), "private", siteId);
const directory = JSON.parse(await readFile(join(folder, "directory.json"), "utf8")) as CommunityDirectory;
if (!Array.isArray(directory.groups) || !Array.isArray(directory.links) || !Array.isArray(directory.notes)) {
  console.error("directory.json debe tener groups, links y notes (ver CommunityDirectory en src/types/content.ts).");
  process.exit(1);
}

/**
 * ! En el remoto el condominio no viene del seed: si aún no existe, se detiene con un mensaje claro
 * ! en vez del error de clave foránea.
 */
const guard = [
  "do $guard$",
  "begin",
  `  if not exists (select 1 from public.communities where id = '${siteId}') then`,
  `    raise exception 'Primero crea el condominio ${siteId} en public.communities y public.community_settings.';`,
  "  end if;",
  "end;",
  "$guard$;",
];

const output = join(folder, "directory.sql");
await writeFile(output, ["begin;", ...guard, buildDirectorySql(siteId, directory), "commit;", ""].join("\n"));
console.log(`Listo: ${output}. Pégalo en el SQL Editor del proyecto de Supabase.`);
