"use client";

import { useEffect, useId, useRef, useState } from "react";
import { QuestionCircleFillIcon } from "./icons";
import { placePopover } from "./place-popover";

type Props = {
  /** De qué es la explicación, para el nombre accesible: "Más información: Muro". */
  about: string;
  /** La explicación completa; lo esencial ya está a la vista. */
  text: string;
};

/** Pausa antes de mostrarlo con el mouse: así no parpadea al pasar de largo. */
const SHOW_DELAY_MS = 200;
/** Al salir, un momento para pasar el mouse al globo sin que se cierre (WCAG 1.4.13). */
const HIDE_DELAY_MS = 150;

/**
 * Signo de pregunta que explica más: deja la frase visible corta. A diferencia de `Tooltip`, también funciona al
 * tocarlo (celular) y con el teclado; con el mouse basta pasar por encima. Al tocarlo queda abierto hasta tocar
 * fuera, tocarlo de nuevo o Esc (`popover="auto"`).
 */
export function HelpTip({ about, text }: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  /** Se abrió tocándolo: pasar el mouse por otro lado no lo cierra. */
  const pinned = useRef(false);
  const wasPinned = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // * Al desplazar la página quedaría lejos de su ícono: se cierra.
  useEffect(() => {
    if (!open) return;
    const close = () => tip.current?.hidePopover?.();
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [open]);

  function show() {
    window.clearTimeout(timer.current);
    if (!tip.current?.showPopover) return;
    tip.current.showPopover();
    placePopover(button.current, tip.current, "bottom");
  }

  function hide() {
    window.clearTimeout(timer.current);
    tip.current?.hidePopover?.();
  }

  const hoverIn = (pointerType: string) => {
    window.clearTimeout(timer.current);
    if (pointerType === "mouse" && !open) timer.current = window.setTimeout(show, SHOW_DELAY_MS);
  };
  const hoverOut = () => {
    window.clearTimeout(timer.current);
    if (!pinned.current) timer.current = window.setTimeout(hide, HIDE_DELAY_MS);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Más información: ${about}`}
        aria-expanded={open}
        aria-controls={id}
        // * El área que se toca mide 44 px; los márgenes evitan que agrande la fila.
        className="-my-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:text-primary"
        onPointerEnter={(event) => hoverIn(event.pointerType)}
        onPointerLeave={hoverOut}
        // * El navegador lo cierra al soltar (toque fuera del globo), antes del clic: se recuerda cómo estaba.
        onPointerDown={() => (wasPinned.current = open && pinned.current)}
        onClick={(event) => {
          // * Con el teclado no hay pointerdown.
          const close = event.detail === 0 ? open : wasPinned.current;
          if (close) return hide();
          pinned.current = true;
          if (!tip.current?.matches(":popover-open")) show();
        }}
      >
        <QuestionCircleFillIcon className="h-5 w-5" />
      </button>
      <div
        ref={tip}
        id={id}
        popover="auto"
        role="note"
        onToggle={(event) => {
          const next = event.newState === "open";
          setOpen(next);
          if (!next) pinned.current = false;
        }}
        onPointerEnter={() => window.clearTimeout(timer.current)}
        onPointerLeave={hoverOut}
        className="[inset:auto] m-0 max-w-[min(20rem,calc(100vw-1rem))] rounded-xl border-0 bg-foreground px-3.5 py-2.5 text-sm leading-relaxed text-background shadow-lg forced-colors:border"
      >
        {text}
      </div>
    </>
  );
}
