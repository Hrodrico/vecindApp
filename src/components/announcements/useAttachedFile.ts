import { useEffect, useState } from "react";

/** Un archivo de la propia app que el aviso trae adjunto (ej: la ficha y la foto de un conserje). */
export type AttachedFile = { href: string; name: string };

/**
 * Descarga el archivo al abrir el formulario y lo entrega como si la persona lo hubiera elegido: se ve, se puede
 * quitar y se publica por el mismo camino. `loading`, mientras llega (publicar antes lo dejaría fuera).
 */
export function useAttachedFile(
  file: AttachedFile | undefined,
  /** Lo que tiene que llegar: con la sesión vencida llega la página de ingreso. */
  type: "application/pdf" | "image/",
  onLoad: (file: File) => void,
  onError: () => void,
): { loading: boolean } {
  const [loading, setLoading] = useState(file !== undefined);
  const href = file?.href;
  const name = file?.name;

  useEffect(() => {
    if (!href || !name) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(href, { signal: controller.signal });
        const received = response.headers.get("Content-Type") ?? "";
        if (!response.ok || !received.startsWith(type)) throw new Error("No llegó el archivo.");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        onLoad(new File([blob], name, { type: received }));
      } catch {
        if (controller.signal.aborted) return;
        onError();
      }
      setLoading(false);
    })();
    return () => controller.abort();
    // * Solo al abrir: los avisos de llegada cambian en cada dibujo y no deben volver a descargarlo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [href, name]);

  return { loading };
}
