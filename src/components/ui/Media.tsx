import Image from "next/image";
import type { ReactNode } from "react";
import type { ImageAsset } from "@/types/content";

type Props = {
  image?: ImageAsset;
  /** Contenido del marcador decorativo cuando no hay foto (ej: un ícono). */
  fallback: ReactNode;
  sizes: string;
  /** Imagen principal visible al cargar (LCP): se pide de inmediato y con prioridad alta. */
  priority?: boolean;
  className?: string;
};

/**
 * Imagen con relación de aspecto fija. Si el contenido aún no tiene foto,
 * muestra un marcador con los colores del tema para no romper el diseño.
 */
export function Media({ image, fallback, sizes, priority, className = "aspect-[4/3]" }: Props) {
  return (
    <div className={`relative overflow-hidden bg-surface ${className}`}>
      {image ? (
        <Image
          src={image.src}
          alt={image.alt}
          fill
          sizes={sizes}
          // `priority` de next/image está deprecado en Next 16.
          loading={priority ? "eager" : undefined}
          fetchPriority={priority ? "high" : undefined}
          placeholder={image.blurDataURL ? "blur" : "empty"}
          blurDataURL={image.blurDataURL}
          unoptimized={image.unoptimized}
          // En modo oscuro las fotos claras brillan sobre el fondo: se atenúan levemente.
          className="object-cover dark:brightness-95"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary to-accent p-6 text-center text-lg font-semibold text-primary-foreground/90"
        >
          {fallback}
        </div>
      )}
    </div>
  );
}
