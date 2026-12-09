import type { PhotoRules } from "@/types/site";
import { PhotoError, type CompressedPhoto } from "./image-compress-rules";

/**
 * Compresión de fotos en el navegador, antes de subirlas: menos datos móviles y menos espacio en la nube.
 * * Cada foto sale en dos versiones: la principal (`maxPhotoDimension`) y una miniatura (`thumbDimension`) para la
 * * grilla del muro y las tiras de miniaturas. Corre en un Web Worker (no congela la pantalla) y, si el navegador
 * * no puede, en la página.
 * * Al redibujar la foto se pierden sus metadatos (EXIF), incluida la ubicación GPS.
 * ! El servidor vuelve a validar tipo, dimensiones y peso (`validatePhoto()`): esto es una ayuda, no un control.
 */

export * from "./image-compress-rules";

let worker: Worker | null | undefined;

function compressionWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker =
      typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined"
        ? new Worker(new URL("./image-compress.worker.ts", import.meta.url), { type: "module" })
        : null;
  } catch {
    worker = null;
  }
  return worker;
}

type WorkerReply = { id: number; photo?: Omit<CompressedPhoto, "where">; error?: string; userFacing?: boolean };
let nextId = 0;

function inWorker(target: Worker, file: File, rules: PhotoRules): Promise<CompressedPhoto> {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const done = () => {
      target.removeEventListener("message", onMessage);
      target.removeEventListener("error", onError);
    };
    const onMessage = (event: MessageEvent<WorkerReply>) => {
      if (event.data.id !== id) return;
      done();
      if (event.data.photo) resolve({ ...event.data.photo, where: "worker" });
      else if (event.data.userFacing) reject(new PhotoError(event.data.error));
      else reject(new Error(event.data.error ?? "El worker no pudo comprimir la foto."));
    };
    const onError = () => {
      done();
      reject(new Error("El worker no cargó."));
    };
    target.addEventListener("message", onMessage);
    target.addEventListener("error", onError);
    target.postMessage({ id, file, rules });
  });
}

/**
 * Comprime una foto en sus dos versiones. Primero en el Web Worker; si falla (navegador sin OffscreenCanvas,
 * el worker no cargó), en la página, con el mismo código.
 */
export async function compressPhoto(
  file: File,
  rules: PhotoRules,
  { useWorker = true }: { useWorker?: boolean } = {},
): Promise<CompressedPhoto> {
  // * `useWorker: false` solo lo usa el diagnóstico de fotos, para medir el respaldo en la página.
  const target = useWorker ? compressionWorker() : null;
  if (target) {
    try {
      return await inWorker(target, file, rules);
    } catch (error) {
      if (error instanceof PhotoError) throw error;
      // * Si el worker falla una vez (no la foto), las siguientes fotos van directo a la página.
      worker = null;
    }
  }
  const { compressInContext } = await import("./image-compress-core");
  return { ...(await compressInContext(file, rules)), where: "page" };
}
