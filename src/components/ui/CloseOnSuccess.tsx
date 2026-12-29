"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type DetailsHTMLAttributes,
  type ReactNode,
} from "react";

const CloseContext = createContext<(() => void) | null>(null);

/**
 * * Lo que contiene un formulario y se cierra al guardarlo con éxito: el "+ Agregar…" (`AddDisclosure`) y el panel
 * * del menú ⋮ (`ActionMenu`). `FormMessage` y `ActionForm` lo piden con `useCloseOnSuccess`, así cada formulario
 * * nuevo se cierra solo, sin tener que recordarlo.
 */
export function CloseOnSuccess({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return <CloseContext value={onClose}>{children}</CloseContext>;
}

/** Cómo cerrar el contenedor del formulario, si está dentro de uno. */
export function useClose() {
  return useContext(CloseContext);
}

/**
 * * Cierra el contenedor del formulario cuando la acción responde con éxito (una vez por resultado). El resultado que
 * * ya estaba al montarse no cuenta: un panel que se abre después de guardar otro no se cierra solo.
 */
export function useCloseOnSuccess(state: { status: string }) {
  const close = useClose();
  const handled = useRef<object | null>(state);
  useEffect(() => {
    if (!close || state.status !== "success" || handled.current === state) return;
    handled.current = state;
    close();
  }, [close, state]);
}

/** Cierra el contenedor cuando `state` responde con éxito, para un resultado que se muestra fuera de él. */
function CloseWhen({ state, onClose }: { state: { status: string }; onClose: () => void }) {
  return (
    <CloseOnSuccess onClose={onClose}>
      <CloseWhenInner state={state} />
    </CloseOnSuccess>
  );
}

function CloseWhenInner({ state }: { state: { status: string } }) {
  useCloseOnSuccess(state);
  return null;
}

/**
 * * Cierra un `<details>` y devuelve el foco a su botón. También si ya lo cerró la página con los datos nuevos (ej: partía
 * * abierto por estar la lista vacía): el foco quedó adentro y se perdería.
 */
export function closeDetails(element: HTMLDetailsElement | null) {
  if (!element) return;
  const active = document.activeElement;
  if (!element.open && active !== document.body && !element.contains(active)) return;
  element.open = false;
  element.querySelector("summary")?.focus();
}

type DetailsProps = DetailsHTMLAttributes<HTMLDetailsElement> & {
  /**
   * El resultado, si su `FormMessage` queda fuera del `<details>` (ej: uno compartido por toda la lista). Solo cierra
   * si el formulario enviado estaba dentro: otra acción de la lista con el mismo resultado no lo cierra.
   */
  closeOn?: { status: string };
};

/**
 * * Un `<details>` con un formulario adentro ("Editar", "Extender plazo"…) que se cierra al guardar con éxito y
 * * devuelve el foco a su botón. Sin JavaScript se abre y cierra igual: el cierre al guardar es lo único que suma.
 */
export function ClosingDetails({ closeOn, children, onSubmit, ...details }: DetailsProps) {
  const ref = useRef<HTMLDetailsElement>(null);
  const submitted = useRef(false);
  const close = useCallback(() => closeDetails(ref.current), []);
  const closeIfSubmitted = useCallback(() => {
    if (!submitted.current) return;
    submitted.current = false;
    close();
  }, [close]);
  return (
    <details
      ref={ref}
      onSubmit={(event) => {
        submitted.current = true;
        onSubmit?.(event);
      }}
      {...details}
    >
      {closeOn && <CloseWhen state={closeOn} onClose={closeIfSubmitted} />}
      <CloseOnSuccess onClose={close}>{children}</CloseOnSuccess>
    </details>
  );
}
