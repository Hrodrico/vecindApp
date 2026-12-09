import type { PhotoRules } from "@/types/site";
import { PhotoError } from "./image-compress-rules";
import { compressInContext } from "./image-compress-core";

/** Web Worker de compresión: recibe `{ id, file, rules }` y responde con las dos versiones o el error. */
self.addEventListener("message", async (event: MessageEvent<{ id: number; file: File; rules: PhotoRules }>) => {
  const { id, file, rules } = event.data;
  try {
    const photo = await compressInContext(file, rules);
    self.postMessage({ id, photo });
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : "No se pudo comprimir la foto.",
      userFacing: error instanceof PhotoError,
    });
  }
});
