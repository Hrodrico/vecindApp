"use client";

import { cloneElement, useEffect, useId, useRef, type ReactElement } from "react";

type Side = "top" | "bottom" | "left" | "right";

type Props = {
  /** Texto del globo: corto, lo que hace el botón. */
  label: string;
  /** Dónde sale; si no cabe en la pantalla, sale al lado contrario. */
  side?: Side;
  /** Sin globo (ej: la barra lateral expandida, donde el nombre ya se ve). */
  disabled?: boolean;
  /**
   * El globo dice algo distinto del nombre accesible del botón (ej: "Expandir menú" en el botón "Menú lateral"):
   * se enlaza como su descripción. Si repite el nombre (un botón de solo ícono con su `aria-label`), no se lee.
   */
  describes?: boolean;
  /** Un solo elemento que se pueda tocar (botón o enlace). */
  children: ReactElement<{ "aria-describedby"?: string }>;
};

/** Pausa antes de mostrarlo con el mouse: así no parpadea al pasar de largo. */
const SHOW_DELAY_MS = 300;
const GAP = 8;
/** Si otro globo se cerró hace poco (ej: recorriendo la barra lateral), el siguiente sale de inmediato. */
let lastHiddenAt = 0;

const flip: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };

/**
 * Globo con el nombre de un botón de solo ícono, igual en toda la app: redondeado, con los colores invertidos
 * del tema. Sale al pasar el mouse (con una pausa) o al llegar con el teclado, y se cierra al salir, al tocar o
 * con Esc. Va en la capa superior (`popover`), así no lo recorta un contenedor que esconde lo que se sale (la
 * barra lateral). En pantallas táctiles no aparece: ahí no hay "pasar el mouse".
 */
export function Tooltip({ label, side = "bottom", disabled = false, describes = false, children }: Props) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const open = useRef(false);

  function place() {
    const anchor = root.current?.firstElementChild?.getBoundingClientRect();
    const box = tip.current;
    if (!anchor || !box) return;
    const { width, height } = box.getBoundingClientRect();
    const fits = (s: Side) =>
      s === "top"
        ? anchor.top - GAP - height >= 0
        : s === "bottom"
          ? anchor.bottom + GAP + height <= window.innerHeight
          : s === "left"
            ? anchor.left - GAP - width >= 0
            : anchor.right + GAP + width <= window.innerWidth;
    const at = fits(side) ? side : flip[side];
    let left =
      at === "left"
        ? anchor.left - GAP - width
        : at === "right"
          ? anchor.right + GAP
          : anchor.left + anchor.width / 2 - width / 2;
    let top =
      at === "top"
        ? anchor.top - GAP - height
        : at === "bottom"
          ? anchor.bottom + GAP
          : anchor.top + anchor.height / 2 - height / 2;
    // * Sin salirse de la pantalla por los costados.
    left = Math.min(Math.max(left, GAP), window.innerWidth - width - GAP);
    top = Math.min(Math.max(top, GAP), window.innerHeight - height - GAP);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  }

  function show() {
    window.clearTimeout(timer.current);
    if (disabled || open.current || !tip.current?.showPopover) return;
    tip.current.showPopover();
    open.current = true;
    place();
  }

  function hide() {
    window.clearTimeout(timer.current);
    if (!open.current) return;
    tip.current?.hidePopover();
    open.current = false;
    lastHiddenAt = Date.now();
  }

  /** Al salir, una pausa breve: así se puede pasar el mouse al globo sin que se cierre (WCAG 1.4.13). */
  function hideSoon() {
    window.clearTimeout(timer.current);
    if (open.current) timer.current = window.setTimeout(hide, 100);
  }

  // * Esc lo cierra sin mover el mouse ni el foco (WCAG 1.4.13).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (disabled) hide();
  }, [disabled]);

  return (
    <span
      ref={root}
      className="contents"
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse" || disabled) return;
        window.clearTimeout(timer.current);
        if (open.current) return;
        if (Date.now() - lastHiddenAt < SHOW_DELAY_MS) show();
        else timer.current = window.setTimeout(show, SHOW_DELAY_MS);
      }}
      onPointerLeave={hideSoon}
      onPointerDown={hide}
      onFocus={(event) => {
        // * Solo con el teclado: un clic también enfoca el botón.
        if ((event.target as HTMLElement).matches(":focus-visible")) show();
      }}
      onBlur={hide}
    >
      {describes && !disabled ? cloneElement(children, { "aria-describedby": id }) : children}
      <span
        ref={tip}
        id={id}
        popover="manual"
        role={describes ? "tooltip" : undefined}
        aria-hidden={describes ? undefined : true}
        className="[inset:auto] m-0 max-w-64 rounded-lg border-0 bg-foreground px-2.5 py-1.5 text-xs font-medium text-background shadow-lg"
      >
        {label}
      </span>
    </span>
  );
}
