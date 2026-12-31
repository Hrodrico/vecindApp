import * as upngModule from "@pdf-lib/upng";
import type { CertificateImage } from "@/types/content";

/**
 * ! La librería exporta por defecto, pero sus tipos declaran exportaciones con nombre: según cómo se empaquete,
 * ! las funciones llegan en `default` o sueltas.
 */
const UPNG = (upngModule as unknown as { default?: typeof upngModule }).default ?? upngModule;

/**
 * * Tiñe un PNG de un solo color conservando su transparencia: el símbolo del condominio es blanco (para ir sobre
 * * el color principal en el header) y en el papel del PDF va en el color principal.
 */
export function tintPng(png: Uint8Array, hex: string): CertificateImage {
  const image = UPNG.decode(png.slice().buffer);
  const [frame] = UPNG.toRGBA8(image);
  const pixels = new Uint8Array(frame);
  const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
  }
  const encoded = new Uint8Array(UPNG.encode([pixels.buffer], image.width, image.height, 0));
  return { pngBase64: Buffer.from(encoded).toString("base64"), width: image.width, height: image.height };
}

/**
 * El símbolo del condominio para el PDF: en su color (encabezado) y en blanco (al centro del QR).
 * Se pide al propio sitio como cualquier archivo de /public
 * (en Vercel esa carpeta no viaja con las funciones). Null si no hay símbolo o no se pudo leer: el PDF sale sin él.
 */
export async function communitySymbols(origin: string, markPath: string | undefined, color: string) {
  if (!markPath) return null;
  try {
    const response = await fetch(new URL(markPath, origin), { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const png = new Uint8Array(await response.arrayBuffer());
    return { primary: tintPng(png, color), white: tintPng(png, "#FFFFFF") };
  } catch {
    return null;
  }
}
