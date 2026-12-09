/**
 * WebP con WebAssembly (libwebp de Squoosh, vía @jsquash/webp), para los navegadores que no generan WebP desde
 * el canvas (Safari, que devuelve PNG) y para las capturas de pantalla sin pérdida (el canvas no lo ofrece).
 * * Se carga solo la primera vez que hace falta y queda en la caché del navegador.
 */

export type WebpOptions = {
  /** Calidad de 0 a 1 (con pérdida). */
  quality?: number;
  /** Sin pérdida: para capturas de pantalla con texto o códigos QR. */
  lossless?: boolean;
};

export async function encodeWebp(image: ImageData, { quality = 0.8, lossless = false }: WebpOptions): Promise<Blob> {
  const { default: encode } = await import("@jsquash/webp/encode");
  const buffer = await encode(image, lossless ? { lossless: 1, quality: 100 } : { quality: Math.round(quality * 100) });
  return new Blob([buffer], { type: "image/webp" });
}
