"use client";

import { useRef, type ReactNode } from "react";
import { useReorderAnimation } from "./useReorderAnimation";

type Props = {
  /** Los `<li>`, cada uno con `data-reorder-key`. */
  children: ReactNode;
  className?: string;
};

/**
 * Lista cuyo orden cambia en el servidor (ej: subir o bajar un contacto del directorio): anima el cambio
 * con `useReorderAnimation` y resalta el elemento del botón que se tocó (el formulario que se envió).
 */
export function ReorderList({ children, className }: Props) {
  const listRef = useRef<HTMLUListElement>(null);
  const touched = useRef<string | null>(null);
  useReorderAnimation(listRef, () => touched.current);

  return (
    <ul
      ref={listRef}
      className={className}
      onSubmitCapture={(event) => {
        const item = (event.target as HTMLElement).closest<HTMLElement>("[data-reorder-key]");
        touched.current = item?.dataset.reorderKey ?? null;
      }}
    >
      {children}
    </ul>
  );
}
