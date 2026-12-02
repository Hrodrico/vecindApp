import type { PhotoRules } from "@/types/site";

/**
 * Compresión de fotos en el navegador, antes de subirlas: menos datos móviles y menos espacio.
 * * Al redibujar la foto en un canvas se pierden sus metadatos (EXIF), incluida la ubicación GPS.
 * ! El servidor vuelve a validar tipo, dimensiones y peso (lib/wall.ts): esto es una ayuda, no un control.
 */

export type CompressionAttempt = { width: number; height: number; quality: number };

const MIN_QUALITY = 0.5;
const QUALITY_STEP = 0.1;
const SCALE_STEP = 0.8;
export const MAX_ATTEMPTS = 10;

/** Primer intento: el lado mayor al máximo permitido (sin agrandar fotos chicas) y la calidad de la config. */
export function firstAttempt(width: number, height: number, rules: PhotoRules): CompressionAttempt {
  const scale = Math.min(1, rules.maxPhotoDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    quality: rules.photoQuality,
  };
}

/** Si la foto aún pesa de más: primero baja la calidad; al llegar al mínimo, achica la foto. */
export function nextAttempt(previous: CompressionAttempt, rules: PhotoRules): CompressionAttempt {
  const quality = Math.round((previous.quality - QUALITY_STEP) * 100) / 100;
  if (quality >= MIN_QUALITY) return { ...previous, quality };
  return {
    width: Math.max(1, Math.round(previous.width * SCALE_STEP)),
    height: Math.max(1, Math.round(previous.height * SCALE_STEP)),
    quality: Math.min(rules.photoQuality, 0.7),
  };
}

export type CompressedPhoto = { blob: Blob; width: number; height: number };

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function compressPhoto(file: File, rules: PhotoRules): Promise<CompressedPhoto> {
  // * imageOrientation: respeta la rotación de la cámara (EXIF) antes de que se pierda.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    let attempt = firstAttempt(bitmap.width, bitmap.height, rules);
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      const canvas = document.createElement("canvas");
      canvas.width = attempt.width;
      canvas.height = attempt.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("El navegador no pudo procesar la foto.");
      context.drawImage(bitmap, 0, 0, attempt.width, attempt.height);

      let blob = await toBlob(canvas, "image/webp", attempt.quality);
      // * Safari en iPhone no genera WebP (devuelve PNG): ahí se usa JPEG.
      if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", attempt.quality);
      if (!blob) throw new Error("El navegador no pudo comprimir la foto.");
      if (blob.size <= rules.maxPhotoBytes) return { blob, width: attempt.width, height: attempt.height };
      attempt = nextAttempt(attempt, rules);
    }
    throw new Error("No se pudo dejar la foto bajo el peso máximo.");
  } finally {
    bitmap.close();
  }
}
