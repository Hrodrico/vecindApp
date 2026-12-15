export type Side = "top" | "bottom" | "left" | "right";

const GAP = 8;
const flip: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };

/**
 * Ubica un globo de la capa superior (`popover`) junto a lo que lo abre: al lado pedido o, si no cabe, al contrario,
 * y sin salirse de la pantalla. Se llama con el globo ya visible: antes no tiene medidas.
 * * `align`: arriba o abajo, centrado (un globo) o alineado al borde izquierdo (una ventana bajo un campo).
 */
export function placePopover(
  anchorElement: Element | null | undefined,
  box: HTMLElement | null,
  side: Side,
  align: "center" | "start" = "center",
) {
  const anchor = anchorElement?.getBoundingClientRect();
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
  const left =
    at === "left"
      ? anchor.left - GAP - width
      : at === "right"
        ? anchor.right + GAP
        : align === "start"
          ? anchor.left
          : anchor.left + anchor.width / 2 - width / 2;
  const top =
    at === "top"
      ? anchor.top - GAP - height
      : at === "bottom"
        ? anchor.bottom + GAP
        : anchor.top + anchor.height / 2 - height / 2;
  box.style.left = `${Math.min(Math.max(left, GAP), window.innerWidth - width - GAP)}px`;
  box.style.top = `${Math.min(Math.max(top, GAP), window.innerHeight - height - GAP)}px`;
}
