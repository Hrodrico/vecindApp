"use client";

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { ChevronDownIcon, PlusIcon } from "@/components/ui/icons";

const CloseContext = createContext<(() => void) | null>(null);

type Props = {
  /** Id del título, para nombrar la sección. */
  id: string;
  /** Lo que se agrega, ej: "Agregar conserje". */
  label: string;
  /** Parte abierto, ej: si la lista aún está vacía. */
  defaultOpen?: boolean;
  children: ReactNode;
};

/**
 * * Agregar algo que se hace de vez en cuando ("+ Agregar conserje", "+ Agregar persona"): cerrado es un
 * * botón con el más y, al tocarlo, se despliega el formulario. Al guardar con éxito se cierra solo
 * * (`FormMessage` lo pide con `useCloseOnSuccess`) y el foco vuelve al botón. Lo que se usa a diario
 * * ("Registrar ingreso") va abierto en `CollapsiblePanel`.
 */
export function AddDisclosure({ id, label, defaultOpen = false, children }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = useCallback(() => {
    const details = ref.current;
    if (!details?.open) return;
    details.open = false;
    details.querySelector("summary")?.focus();
  }, []);

  return (
    <section aria-labelledby={id}>
      <details
        ref={ref}
        open={defaultOpen}
        className="group/add rounded-3xl border-2 border-dashed border-border transition-colors open:border-transparent open:bg-surface not-open:hover:border-accent not-open:hover:bg-accent/15"
      >
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-3xl p-4 sm:px-6 [&::-webkit-details-marker]:hidden">
          <PlusIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
          <h2 id={id} className="text-lg font-semibold">
            {label}
          </h2>
          <ChevronDownIcon
            aria-hidden
            className="ml-auto h-6 w-6 shrink-0 transition-transform duration-200 group-open/add:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="space-y-4 px-4 pb-6 sm:px-6">
          <CloseContext value={close}>{children}</CloseContext>
        </div>
      </details>
    </section>
  );
}

/** Cierra el `AddDisclosure` que contiene al formulario cuando la acción responde con éxito (una vez por resultado). */
export function useCloseOnSuccess(state: { status: string }) {
  const close = useContext(CloseContext);
  const handled = useRef<object | null>(null);
  useEffect(() => {
    if (!close || state.status !== "success" || handled.current === state) return;
    handled.current = state;
    close();
  }, [close, state]);
}
