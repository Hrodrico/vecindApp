/** Cuánto se espera a que la pantalla termine de cambiar después de una acción. */
const WAIT = 2000;
const CONTAINERS = "section, article, [role=region], main";

const focusLost = () => !document.activeElement || document.activeElement === document.body;
const visible = (element: Element) => element.checkVisibility?.() ?? true;

/**
 * * Para que el foco no se pierda cuando desaparece lo que se tocó (ej: borrar un comentario u ocultar un aviso): sin
 * * esto vuelve al inicio de la página, y quien usa teclado o lector de pantalla parte de nuevo.
 *
 * Se llama antes del cambio y devuelve la función que se llama después. Si el botón sigue (solo estuvo deshabilitado),
 * el foco vuelve a él; si no, a la sección donde estaba. Si algo ya movió el foco, no hace nada.
 */
export function keepFocus(): () => void {
  const origin = document.activeElement;
  // * Sin foco en un control no hay nada que cuidar (ej: Safari no enfoca el botón que se toca con el mouse).
  if (!(origin instanceof HTMLElement) || origin === document.body) return () => {};
  const containers: HTMLElement[] = [];
  for (let node = origin.parentElement; node; node = node.parentElement) {
    if (node.matches(CONTAINERS)) containers.push(node);
  }

  return () => {
    const observer = new MutationObserver(check);
    const timer = setTimeout(stop, WAIT);

    function stop() {
      observer.disconnect();
      clearTimeout(timer);
      document.removeEventListener("pointerdown", stop);
    }

    function check() {
      if (!focusLost()) {
        // * Mientras siga en el botón, este todavía puede desaparecer; en otro lado, alguien ya lo movió.
        if (document.activeElement !== origin) stop();
        return;
      }
      if (origin instanceof HTMLElement && origin.isConnected) {
        if (!origin.matches(":disabled")) origin.focus({ preventScroll: true });
        return;
      }
      const container = containers.find((element) => element.isConnected && visible(element));
      stop();
      if (!container) return;
      // * Una sección no se enfoca sola: tabindex -1 la deja recibir el foco sin sumarla al orden del Tab.
      if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
      container.focus({ preventScroll: true });
    }

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["disabled"],
    });
    // * Tocar otra parte de la pantalla es decisión de la persona: no se le devuelve el foco.
    document.addEventListener("pointerdown", stop);
    check();
  };
}
