/**
 * Carga inicial del censo de mascotas desde `private/<SITE_ID>/pets.json` (formato `PetsImport` en
 * src/types/content.ts): crea cada mascota en su vivienda y sube su foto, achicada como las de la app.
 *
 * * Uso: `SITE_ID=<id> SUPABASE_URL=<url> SUPABASE_SECRET_KEY=<clave> npm run db:pets` revisa todo sin escribir;
 * * agrega `-- --apply` para cargar. Primero contra Supabase local (`supabase status`), después contra el remoto.
 * * Las fotos se achican con `sips` (viene con macOS), en JPEG: la app también los acepta.
 * ! Usa la clave secreta (salta RLS): solo en tu equipo, nunca en .env versionado; bórrala de la terminal al
 * ! terminar. Solo para la carga inicial: se detiene si el condominio ya tiene mascotas.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { petRow } from "../src/lib/store/pet-row.ts";
import { preparePetsImport } from "../src/sites/pets-import.ts";
import type { PetsImport } from "../src/types/content.ts";
import type { SiteConfig } from "../src/types/site.ts";

const run = promisify(execFile);
const apply = process.argv.includes("--apply");
const { SITE_ID: siteId, SUPABASE_URL: url, SUPABASE_SECRET_KEY: secretKey } = process.env;
if (!siteId || !/^[a-z0-9-]+$/.test(siteId) || !url || !secretKey) {
  console.error(
    "Indica condominio y proyecto: SITE_ID=<id> SUPABASE_URL=<url> SUPABASE_SECRET_KEY=<clave> npm run db:pets",
  );
  process.exit(1);
}

// ! La clave pública (publishable o anon) no tiene permisos sobre pets: respondería 403 sin explicar por qué.
if (secretKey.startsWith("sb_publishable_") || jwtRole(secretKey) === "anon") {
  console.error("Esa es la clave pública: usa la secreta (sb_secret_…, Project Settings → API Keys → Secret keys).");
  process.exit(1);
}

function jwtRole(key: string): string | undefined {
  const payload = key.split(".")[1];
  if (!payload) return undefined;
  try {
    return (JSON.parse(Buffer.from(payload, "base64url").toString()) as { role?: string }).role;
  } catch {
    return undefined;
  }
}

const privateDir = join(process.cwd(), "private");
const data = JSON.parse(await readFile(join(privateDir, siteId, "pets.json"), "utf8")) as PetsImport;
const { config } = (await import(`../src/sites/${siteId}/config.ts`)) as { config: SiteConfig };
const rules = config.pets;
const supabase = createClient(url, secretKey, { auth: { persistSession: false } });

const {
  count,
  status,
  error: countError,
} = await supabase.from("pets").select("id", { count: "exact", head: true }).eq("community_id", siteId);
// ! Con head: true no llega el cuerpo: sin el código HTTP el error sale vacío (401 = clave, 404 = URL o tabla).
if (countError) throw new Error(`No se pudo leer el censo (HTTP ${status}): ${countError.message || "sin detalle"}`);
if (count) {
  console.error(`El condominio ya tiene ${count} mascotas: la carga inicial no sincroniza cambios.`);
  process.exit(1);
}

const { data: units, error: unitsError } = await supabase.from("units").select("id, label").eq("community_id", siteId);
if (unitsError) throw new Error(`No se pudieron leer las viviendas: ${unitsError.message}`);
const { pets, warnings } = preparePetsImport(data, units, new Date());

/** Achica la foto a JPEG dentro del máximo de la app, bajando la calidad si aún pesa más de lo permitido. */
async function shrink(source: string, output: string, dimension: number, maxBytes: number) {
  for (let quality = Math.round(rules.photoQuality * 100); quality >= 30; quality -= 10) {
    await run("sips", [
      "-s",
      "format",
      "jpeg",
      "-s",
      "formatOptions",
      String(quality),
      "-Z",
      String(dimension),
      source,
      "--out",
      output,
    ]);
    if ((await stat(output)).size <= maxBytes) break;
  }
  const { stdout } = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", output]);
  const [width, height] = [/pixelWidth: (\d+)/, /pixelHeight: (\d+)/].map((re) => Number(stdout.match(re)?.[1]));
  const bytes = await readFile(output);
  if (bytes.length > maxBytes) throw new Error("pesa más de lo permitido aun con calidad baja");
  return { bytes, width, height };
}

const work = await mkdtemp(join(tmpdir(), "pets-import-"));
let created = 0;
let photos = 0;
try {
  for (const pet of pets) {
    let photo: { main: Awaited<ReturnType<typeof shrink>>; thumb: Awaited<ReturnType<typeof shrink>> } | undefined;
    if (pet.photo) {
      try {
        const source = join(privateDir, pet.photo);
        const main = await shrink(source, join(work, "main.jpg"), rules.maxPhotoDimension, rules.maxPhotoBytes);
        const thumb = await shrink(source, join(work, "thumb.jpg"), rules.thumbDimension, rules.thumbMaxBytes);
        photo = { main, thumb };
      } catch (error) {
        warnings.push(`${pet.source}: la foto no se pudo preparar (${(error as Error).message}), va sin foto.`);
      }
    }
    if (!apply) {
      created += 1;
      if (photo) photos += 1;
      continue;
    }

    const { data: row, error } = await supabase
      .from("pets")
      .insert({ community_id: siteId, unit_id: pet.unitId, ...petRow(pet.input) })
      .select("id")
      .single();
    if (error) {
      warnings.push(`${pet.source}: no se pudo crear (${error.message}).`);
      continue;
    }
    created += 1;
    if (!photo) continue;

    // * Igual que la app: los archivos primero y el registro después; si el registro falla, se borran.
    const base = `${siteId}/${row.id}/${randomUUID()}`;
    const files = [`${base}.jpg`, `${base}.thumb.jpg`];
    const bucket = supabase.storage.from("pets");
    const uploads = await Promise.all([
      bucket.upload(files[0], photo.main.bytes, { contentType: "image/jpeg", upsert: false }),
      bucket.upload(files[1], photo.thumb.bytes, { contentType: "image/jpeg", upsert: false }),
    ]);
    const uploadError = uploads.find((result) => result.error)?.error;
    const { error: photoError } = uploadError
      ? { error: uploadError }
      : await supabase.from("pet_photos").insert({
          community_id: siteId,
          pet_id: row.id,
          storage_path: files[0],
          thumb_path: files[1],
          width: photo.main.width,
          height: photo.main.height,
          sort_order: 0,
        });
    if (photoError) {
      await bucket.remove(files);
      warnings.push(`${pet.source}: la foto no se pudo subir (${photoError.message}), va sin foto.`);
      continue;
    }
    photos += 1;
  }
} finally {
  await rm(work, { recursive: true, force: true });
}

for (const warning of warnings) console.warn(`! ${warning}`);
console.log(
  [
    apply
      ? `Listo: ${created} mascotas cargadas, ${photos} con foto.`
      : `Revisión (sin escribir): ${created} mascotas listas, ${photos} con foto.`,
    `${warnings.length} avisos. Las que van sin foto la suben sus titulares en la app.`,
    apply ? "" : "Para cargar, repite con `-- --apply`.",
  ]
    .filter(Boolean)
    .join("\n"),
);
