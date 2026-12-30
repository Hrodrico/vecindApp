/** Cuánto se espera a que la pantalla termine de cambiar después de una acción. */
const WAIT = 2000;
const CONTAINERS = "section, article, [role=region], main";

const focusLost = () => !document.activeElement || document.activeElement === document.body;
const visible = (element: Element) => element.checkVisibility?.() ?? true;

/**
 * * Como `keepFocus`, cuando se sabe dónde debe seguir la persona (ej: quitó un archivo, vuelve al botón de agregar).
 *
 * Se llama antes del cambio. Solo mueve el foco si estaba en un control y se perdió al desaparecer: si la persona ya
 * iba a otro campo, lo deja ahí.
 */
export function moveFocusIfLost(target: () => HTMLElement | null | undefined): void {
  if (focusLost()) return;
  requestAnimationFrame(() => {
    if (focusLost()) target()?.focus();
  });
}

/** Las secciones donde está un elemento, de la más cercana a la más amplia. */
function containersOf(element: HTMLElement) {
  const containers: HTMLElement[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node.matches(CONTAINERS)) containers.push(node);
  }
  return containers;
}

/**
 * * Para que el foco no se pierda cuando desaparece lo que se tocó (ej: borrar un comentario u ocultar un aviso): sin
 * * esto vuelve al inicio de la página, y quien usa teclado o lector de pantalla parte de nuevo.
 *
 * Se llama antes del cambio y devuelve la función que se llama después. Si el botón sigue (solo estuvo deshabilitado),
 * el foco vuelve a él; si no, a la sección donde estaba. Si algo ya movió el foco, lo deja ahí, y cuida ese lugar por
 * si también desaparece (ej: al dar de baja, el foco pasa al menú de la tarjeta y luego se va la tarjeta entera).
 */
export function keepFocus(): () => void {
  const start = document.activeElement;
  // * Sin foco en un control no hay nada que cuidar (ej: Safari no enfoca el botón que se toca con el mouse).
  if (!(start instanceof HTMLElement) || start === document.body) return () => {};
  let origin = start;
  let containers = containersOf(start);

  return () => {
    const observer = new MutationObserver(check);
    const timer = setTimeout(stop, WAIT);

    function stop() {
      observer.disconnect();
      clearTimeout(timer);
      document.removeEventListener("pointerdown", stop);
      document.removeEventListener("focusin", follow);
    }

    function follow() {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || focusLost() || active === origin) return;
      origin = active;
      containers = containersOf(active);
    }

    function check() {
      if (!focusLost()) return;
      if (origin.isConnected) {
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
    document.addEventListener("focusin", follow);
    follow();
    check();
  };
}
