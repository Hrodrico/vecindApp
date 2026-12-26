"use client";

import { useLayoutEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

type Kept = { nodes: Node[]; bodyClass: string; scroll: number };

/** * La pantalla guardada, de un formulario al destino de su redirect: la navegación no recarga la página. */
let kept: Kept | null = null;

/**
 * Dentro de un formulario cuya acción lleva a otra pantalla: guarda cómo se ve esta mientras se envía, para que el
 * destino la siga mostrando con <KeptScreen> hasta estar listo. Si la acción falla, se descarta.
 */
export function KeepScreen() {
  const { pending } = useFormStatus();
  useLayoutEffect(() => {
    if (!pending) {
      kept = null;
      return;
    }
    const visible = [...document.body.children].filter(
      (element) => element.tagName !== "SCRIPT" && element.getClientRects().length > 0,
    );
    kept = {
      nodes: visible.map((element) => element.cloneNode(true)),
      bodyClass: document.body.className,
      scroll: window.scrollY,
    };
  }, [pending]);
  return null;
}

/**
 * En el fallback del <Suspense> del destino, junto a su esqueleto: tapa todo con la pantalla anterior y se va sola al
 * llegar el contenido. Así se pasa de una a la otra sin un esqueleto entremedio. Sin pantalla guardada (se entró por
 * otro camino), no hace nada.
 * ! Fuera de <SkeletonPage>: su animación de opacidad la dejaría transparente.
 */
export function KeptScreen() {
  const cover = useRef<HTMLDivElement>(null);
  const own = useRef<Kept | null>(null);
  useLayoutEffect(() => {
    const element = cover.current;
    own.current ??= kept;
    kept = null;
    if (!element || !own.current) return;
    const { nodes, bodyClass, scroll } = own.current;
    const page = document.createElement("div");
    page.className = bodyClass;
    page.append(...nodes);
    element.replaceChildren(page);
    element.hidden = false;
    element.scrollTop = scroll;
  }, []);
  // * Es una copia sin vida: ni foco ni lectura (el esqueleto ya anuncia "Cargando…"). `m-0`: el margen de un
  // * `space-y-*` alrededor la acortaría y se asomaría el menú de abajo.
  return (
    <div
      ref={cover}
      hidden
      inert
      aria-hidden
      className="fixed inset-0 z-50 m-0 overflow-hidden bg-background print:hidden"
    />
  );
}
