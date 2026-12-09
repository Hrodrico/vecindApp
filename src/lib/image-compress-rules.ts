import type { PhotoRules } from "@/types/site";

/**
 * Reglas puras de la compresión de fotos (tamaños, intentos, tipos y mensajes), compartidas por la página y el
 * Web Worker.
 * ! El worker no puede importar `image-compress.ts`: ese archivo crea el worker y la referencia circular deja
 * ! colgado el build de Turbopack.
 */

export type CompressionAttempt = { width: number; height: number; quality: number };

/** Hasta dónde se comprime una versión: lado mayor, peso y calidad inicial. */
export type CompressionTarget = { maxDimension: number; maxBytes: number; quality: number };

const MIN_QUALITY = 0.5;
const QUALITY_STEP = 0.1;
const SCALE_STEP = 0.8;
export const MAX_ATTEMPTS = 10;
/** Capturas de pantalla (PNG): más calidad, para que se lean el texto chico, los números y los QR. */
export const SCREENSHOT_QUALITY = 0.9;

/** Una captura de pantalla llega como PNG; las fotos de la cámara, como JPEG o HEIC. */
export const isScreenshot = (type: string) => type === "image/png";

export function mainTarget(rules: PhotoRules, screenshot: boolean): CompressionTarget {
  return {
    maxDimension: rules.maxPhotoDimension,
    maxBytes: rules.maxPhotoBytes,
    quality: screenshot ? Math.max(SCREENSHOT_QUALITY, rules.photoQuality) : rules.photoQuality,
  };
}

export const thumbTarget = (rules: PhotoRules): CompressionTarget => ({
  maxDimension: rules.thumbDimension,
  maxBytes: rules.thumbMaxBytes,
  quality: rules.photoQuality,
});

/** Primer intento: el lado mayor al máximo permitido (sin agrandar fotos chicas) y la calidad inicial. */
export function firstAttempt(width: number, height: number, target: CompressionTarget): CompressionAttempt {
  const scale = Math.min(1, target.maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    quality: target.quality,
  };
}

/** Si la foto aún pesa de más: primero baja la calidad; al llegar al mínimo, achica la foto. */
export function nextAttempt(previous: CompressionAttempt, target: CompressionTarget): CompressionAttempt {
  const quality = Math.round((previous.quality - QUALITY_STEP) * 100) / 100;
  if (quality >= MIN_QUALITY) return { ...previous, quality };
  return {
    width: Math.max(1, Math.round(previous.width * SCALE_STEP)),
    height: Math.max(1, Math.round(previous.height * SCALE_STEP)),
    quality: Math.min(target.quality, 0.7),
  };
}

/** Quién codificó la foto: el canvas del navegador, WebAssembly (Safari) o JPEG si nada genera WebP. */
export type PhotoEncoder = "canvas" | "wasm" | "wasm-lossless" | "jpeg";

export type PhotoVersion = { blob: Blob; width: number; height: number };

export type CompressedPhoto = {
  main: PhotoVersion;
  thumb: PhotoVersion;
  encoder: PhotoEncoder;
  /** Dónde se comprimió y cuánto demoró (diagnóstico). */
  where: "worker" | "page";
  ms: number;
};

/** Agrega la foto y su miniatura a lo que se envía al servidor (campos `photo` y `thumb`). */
export function appendPhoto(form: FormData, photo: CompressedPhoto) {
  form.set("photo", photo.main.blob);
  form.set("thumb", photo.thumb.blob);
}

/** Mensaje claro si el navegador no puede leer la foto (ej: HEIC en Chrome de Windows). */
export function unreadablePhotoMessage(file: { name: string; type: string }): string {
  const heic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  return heic
    ? "Este navegador no puede leer fotos HEIC. Súbela desde el iPhone o conviértela a JPEG."
    : "No se pudo leer la foto. Prueba con otra en formato JPEG o PNG.";
}

/** Error para mostrar a la persona (la foto no sirve): no se reintenta en la página. */
export class PhotoError extends Error {}
