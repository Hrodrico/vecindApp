"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { placePopover } from "./place-popover";
import { useDismiss } from "./useDismiss";

type Props = {
  open: boolean;
  /** `byKey`: se cerró con Esc (el foco vuelve a lo que la abrió). */
  onClose: (byKey: boolean) => void;
  /** Lo que la abre: la ventana sale bajo él (o sobre él, si abajo no cabe). */
  anchorRef: RefObject<HTMLElement | null>;
  /** El campo completo: tocar dentro de él no la cierra. */
  rootRef: RefObject<HTMLElement | null>;
  /** Nombre de la ventana para el lector de pantalla, ej: "Elegir el día". */
  label: string;
  children: ReactNode;
};

/**
 * Ventana de un campo que se elige tocando (calendario, hora), igual en toda la app: una tarjeta del tema bajo el
 * campo, en la capa superior (`popover`) para que no la recorte una tarjeta ni la barra lateral, y que sigue al
 * campo si la página se desplaza. Se cierra con Esc, al tocar fuera o al llevar el foco fuera del campo.
 */
export function PickerPopover({ open, onClose, anchorRef, rootRef, label, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useDismiss(open, rootRef, onClose);

  useLayoutEffect(() => {
    const element = box.current;
    if (!open || !element) return;
    element.showPopover?.();
    const place = () => placePopover(anchorRef.current, element, "bottom", "start");
    place();
    // * Si no cabe ni bajo ni sobre el campo (ej: el celular, con el campo a media pantalla), sube la página lo
    // * justo para que salga bajo él, sin pasar el header (~5 rem), en vez de taparlo.
    const anchor = anchorRef.current?.getBoundingClientRect();
    const needed = element.getBoundingClientRect().height + 16;
    if (anchor && window.innerHeight - anchor.bottom < needed && anchor.top < needed) {
      window.scrollBy({ top: Math.min(needed - (window.innerHeight - anchor.bottom), anchor.top - 80) });
    }
    // * También si cambia de alto (ej: aparece "Borrar" al elegir la hora): si no, quedaría cortada abajo.
    const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    resized?.observe(element);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      resized?.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, anchorRef]);

  // * Con el teclado: si el foco sale del campo (Tab), la ventana se cierra sola.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const root = rootRef.current;
    if (!open || !root) return;
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && !root.contains(next)) close.current(false);
    };
    root.addEventListener("focusout", onFocusOut);
    return () => root.removeEventListener("focusout", onFocusOut);
  }, [open, rootRef]);

  if (!open) return null;
  return (
    <div
      ref={box}
      popover="manual"
      role="dialog"
      aria-label={label}
      className="[inset:auto] m-0 max-w-[calc(100vw-1rem)] rounded-2xl border border-border bg-background p-3 text-foreground shadow-xl"
    >
      {children}
    </div>
  );
}
