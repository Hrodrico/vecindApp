"use client";

import { useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { useDismiss } from "@/components/ui/useDismiss";

/**
 * * La parte de un gráfico que se mira (una barra, un trozo del anillo): con el mouse al pasar, en el celular al
 * * tocarla (otro toque o tocar fuera la suelta) y con el teclado con las flechas, para el lector de pantalla.
 * * `initial` es la que se elige al llegar con el teclado (ej: el mes en curso).
 */
export function useChartSelection(count: number, initial: number) {
  const [active, setActive] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<string>("mouse");
  useDismiss(active !== null, rootRef, () => setActive(null));

  const mark = (index: number) => ({
    onPointerDown: (event: PointerEvent) => {
      pointer.current = event.pointerType;
    },
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType === "mouse") setActive(index);
    },
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType === "mouse") setActive(null);
    },
    // * Con el dedo no hay "pasar por encima": el toque la elige o la suelta.
    onClick: () => {
      if (pointer.current !== "mouse") setActive((current) => (current === index ? null : index));
    },
  });

  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) {
      if (event.key === "Home") setActive(0);
      else if (event.key === "End") setActive(count - 1);
      else return;
    } else {
      setActive((current) => Math.min(count - 1, Math.max(0, (current ?? initial) + (current === null ? 0 : step))));
    }
    event.preventDefault();
  };

  return {
    active,
    rootRef,
    mark,
    focusProps: {
      tabIndex: 0,
      onKeyDown,
      // * El mouse y el dedo no enfocan el gráfico: el borde de foco es para quien llega con el teclado.
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
      // * Solo al llegar con el teclado: un toque también enfoca, y elegiría el mes en curso antes que el tocado.
      onFocus: (event: FocusEvent) => {
        if (event.currentTarget.matches(":focus-visible")) setActive((current) => current ?? initial);
      },
      onBlur: () => setActive(null),
    },
  };
}
