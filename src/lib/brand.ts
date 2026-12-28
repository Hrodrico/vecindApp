import { readFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";

const mimeTypes: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

/**
 * Lee un logo de /public/logos como data URL (ej: "/logos/simbolo.png"), para usarlo dentro de ImageResponse (íconos).
 * * "use cache": se resuelve en el build, así los íconos quedan estáticos y no se lee /public en
 * * el servidor (en Vercel esa carpeta no viaja con las funciones).
 * ! La carpeta va escrita en la ruta: con `join("public", publicPath)`, Next no sabe qué archivo se lee y mete /public
 * ! entero (con los 23 MB del escáner, que solo usa el navegador) en casi todas las funciones de Vercel.
 */
export async function publicFileAsDataUrl(publicPath: string): Promise<string> {
  "use cache";
  const buffer = await readFile(join(process.cwd(), "public", "logos", basename(publicPath)));
  const mime = mimeTypes[extname(publicPath).toLowerCase()] ?? "application/octet-stream";
  return `data:${mime};base64,${buffer.toString("base64")}`;
}
