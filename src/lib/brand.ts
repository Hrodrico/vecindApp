import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const mimeTypes: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

/**
 * Lee un archivo de /public como data URL, para usarlo dentro de ImageResponse (íconos).
 * * "use cache": se resuelve en el build, así los íconos quedan estáticos y no se lee /public en
 * * el servidor (en Vercel esa carpeta no viaja con las funciones).
 */
export async function publicFileAsDataUrl(publicPath: string): Promise<string> {
  "use cache";
  const buffer = await readFile(join(process.cwd(), "public", publicPath));
  const mime = mimeTypes[extname(publicPath).toLowerCase()] ?? "application/octet-stream";
  return `data:${mime};base64,${buffer.toString("base64")}`;
}
