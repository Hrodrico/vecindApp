/**
 * * Sube una foto de muestra (y su miniatura) a cada ruta que dejó registrada `datos.sql`, para que las páginas
 * * carguen fotos de verdad. Solo contra Supabase local: ver `scripts/supabase-local.mjs`.
 */
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { localQuery, localSupabase } from "../supabase-local.mjs";

const { url, secretKey } = localSupabase();
const supabase = createClient(url, secretKey, { auth: { persistSession: false } });

/** Una imagen con un degradado, del tamaño y el peso de las que comprime la app. */
async function sample(width, height) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2f6f5e"/><stop offset="1" stop-color="#d8c27a"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${width * 0.7}" cy="${height * 0.35}" r="${height * 0.18}" fill="#f4efe4" opacity="0.6"/>
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 70 }).toBuffer();
}

const files = {
  photo: await sample(1280, 960),
  thumb: await sample(480, 360),
  parcel: await sample(960, 720),
  parcelThumb: await sample(320, 240),
};

const rows = localQuery(`
  select 'wall', storage_path, thumb_path, 'photo' from wall_photos
  union all select 'maintenance', storage_path, thumb_path, 'photo' from maintenance_photos
  union all select 'pets', storage_path, thumb_path, 'photo' from pet_photos
  union all select 'announcements', storage_path, thumb_path, 'photo' from announcement_photos
  union all select 'logbook', storage_path, thumb_path, 'parcel' from logbook_photos
  union all select 'parcels', photo_path, photo_thumb_path, 'parcel' from parcels where photo_path is not null
`);
const uploads = rows.flatMap(([bucket, path, thumb, size]) => [
  { bucket, path, body: size === "parcel" ? files.parcel : files.photo },
  ...(thumb ? [{ bucket, path: thumb, body: size === "parcel" ? files.parcelThumb : files.thumb }] : []),
]);

let done = 0;
let failed = 0;
const queue = [...uploads];
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const { error } = await supabase.storage
        .from(item.bucket)
        .upload(item.path, item.body, { contentType: "image/webp", upsert: true });
      if (error) failed += 1;
      else done += 1;
      if ((done + failed) % 250 === 0) console.log(`${done + failed} de ${uploads.length}…`);
    }
  }),
);
console.log(`Fotos subidas: ${done} de ${uploads.length}${failed ? ` (${failed} fallaron)` : ""}.`);
if (failed) process.exitCode = 1;
