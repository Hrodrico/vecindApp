import type { PhotoRules } from "@/types/site";
import {
  firstAttempt,
  isScreenshot,
  mainTarget,
  MAX_ATTEMPTS,
  nextAttempt,
  PhotoError,
  thumbTarget,
  unreadablePhotoMessage,
  type CompressedPhoto,
  type CompressionTarget,
  type PhotoEncoder,
  type PhotoVersion,
} from "./image-compress-rules";
import { encodeWebp } from "./webp-encoder";

/**
 * Núcleo de la compresión: el mismo código corre en el Web Worker (OffscreenCanvas) y en la página (canvas).
 * * WebP primero con el canvas; si el navegador entrega otro tipo (Safari: PNG), con WebAssembly; y si eso
 * * tampoco funciona, JPEG. Se decide por el tipo real del archivo generado, nunca por el navegador.
 */

type Surface = {
  toBlob(type: string, quality: number): Promise<Blob | null>;
  imageData(): ImageData;
};

type Canvas2D = {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
};

/** OffscreenCanvas en el worker (y donde exista); el canvas de la página si no. */
function canvas2d(width: number, height: number): Canvas2D {
  const canvas =
    typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(width, height) : document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d") as Canvas2D["context"] | null;
  if (!context) throw new Error("El navegador no pudo procesar la foto.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

/**
 * Dibuja la foto al tamaño pedido.
 * * Se achica por mitades hasta quedar a menos del doble: de un salto (ej: 4032 → 1280 px) el canvas promedia pocos
 * * píxeles y el ruido de la cámara se vuelve grano (aliasing), que se ve peor y pesa más al comprimir.
 */
function surface(source: ImageBitmap, width: number, height: number): Surface {
  let current: CanvasImageSource = source;
  let currentWidth = source.width;
  let currentHeight = source.height;
  while (currentWidth / 2 >= width && currentHeight / 2 >= height) {
    const half = canvas2d(Math.round(currentWidth / 2), Math.round(currentHeight / 2));
    half.context.drawImage(current, 0, 0, half.canvas.width, half.canvas.height);
    current = half.canvas;
    currentWidth = half.canvas.width;
    currentHeight = half.canvas.height;
  }
  const { canvas, context } = canvas2d(width, height);
  context.drawImage(current, 0, 0, width, height);
  return {
    // * En el worker no existe HTMLCanvasElement: se distingue por el método.
    toBlob: (type, quality) =>
      "convertToBlob" in canvas
        ? canvas.convertToBlob({ type, quality }).catch(() => null)
        : new Promise((resolve) => canvas.toBlob(resolve, type, quality)),
    imageData: () => context.getImageData(0, 0, width, height),
  };
}

/** Lo que ya se sabe de este navegador: si el canvas genera WebP y si WebAssembly funciona. */
type Support = { canvasWebp?: boolean; wasm?: boolean };
const support: Support = {};

async function encode(target: Surface, quality: number): Promise<{ blob: Blob; encoder: PhotoEncoder }> {
  if (support.canvasWebp !== false) {
    const blob = await target.toBlob("image/webp", quality);
    if (blob?.type === "image/webp") {
      support.canvasWebp = true;
      return { blob, encoder: "canvas" };
    }
    support.canvasWebp = false;
  }
  if (support.wasm !== false) {
    try {
      const blob = await encodeWebp(target.imageData(), { quality });
      support.wasm = true;
      return { blob, encoder: "wasm" };
    } catch {
      support.wasm = false;
    }
  }
  const jpeg = await target.toBlob("image/jpeg", quality);
  if (!jpeg) throw new Error("El navegador no pudo comprimir la foto.");
  return { blob: jpeg, encoder: "jpeg" };
}

async function version(
  bitmap: ImageBitmap,
  goal: CompressionTarget,
  lossless: boolean,
): Promise<PhotoVersion & { encoder: PhotoEncoder }> {
  let attempt = firstAttempt(bitmap.width, bitmap.height, goal);
  // * Captura de pantalla: primero sin pérdida, si cabe en el peso máximo no se pierde nada.
  if (lossless && support.wasm !== false) {
    try {
      const blob = await encodeWebp(surface(bitmap, attempt.width, attempt.height).imageData(), { lossless: true });
      support.wasm = true;
      if (blob.size <= goal.maxBytes)
        return { blob, width: attempt.width, height: attempt.height, encoder: "wasm-lossless" };
    } catch {
      support.wasm = false;
    }
  }
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const { blob, encoder } = await encode(surface(bitmap, attempt.width, attempt.height), attempt.quality);
    if (blob.size <= goal.maxBytes) return { blob, width: attempt.width, height: attempt.height, encoder };
    attempt = nextAttempt(attempt, goal);
  }
  throw new PhotoError("No se pudo dejar la foto bajo el peso máximo.");
}

export async function compressInContext(
  file: Blob & { name?: string },
  rules: PhotoRules,
): Promise<Omit<CompressedPhoto, "where">> {
  const started = performance.now();
  let bitmap: ImageBitmap;
  try {
    // * imageOrientation: respeta la rotación de la cámara (EXIF) antes de que se pierda.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoError(unreadablePhotoMessage({ name: file.name ?? "", type: file.type }));
  }
  try {
    const screenshot = isScreenshot(file.type);
    const { encoder, ...main } = await version(bitmap, mainTarget(rules, screenshot), screenshot);
    const thumb = await version(bitmap, thumbTarget(rules), false);
    return {
      main,
      thumb: { blob: thumb.blob, width: thumb.width, height: thumb.height },
      encoder,
      ms: Math.round(performance.now() - started),
    };
  } finally {
    bitmap.close();
  }
}
