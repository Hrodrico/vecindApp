import generated from "@/generated/image-placeholders.json";
import type { ImageAsset } from "@/types/content";

// Lo genera scripts/generate-image-placeholders.mjs (npm run images:placeholders).
const placeholders: Record<string, string> = generated;

/** Agrega la vista previa generada a una imagen local, si existe y no trae una propia. */
export function withPlaceholder(image: ImageAsset): ImageAsset {
  const blurDataURL = image.blurDataURL ?? placeholders[image.src];
  return blurDataURL ? { ...image, blurDataURL } : image;
}
