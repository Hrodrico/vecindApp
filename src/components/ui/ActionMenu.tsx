"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CloseOnSuccess } from "./CloseOnSuccess";
import { CloseIcon, MoreVerticalIcon } from "@/components/ui/icons";
import { useDismiss } from "@/components/ui/useDismiss";

/** Opción del menú: un enlace (ej: Editar, otra página; con `download`, un archivo) o un panel que se abre en la tarjeta. */
export type MenuAction = {
  id: string;
  label: string;
  /** Quita o borra algo (ej: Borrar publicación, Dar de baja): va en rojo y separada de las demás por una línea. */
  destructive?: boolean;
} & ({ href: string; download?: boolean; panel?: never } | { panel: ReactNode; href?: never; download?: never });

type Props = {
  /** Nombre accesible del botón, ej: 'Opciones de la publicación "Navidad"'. */
  label: string;
  /** Solo las que el perfil puede usar; sin ninguna, el menú no se muestra. */
  actions: MenuAction[];
  /** Posición del botón; por defecto en la esquina de la tarjeta (que debe ser `relative`). */
  className?: string;
};

const itemClass =
  "flex min-h-11 w-full items-center px-4 text-left font-semibold transition hover:bg-surface focus-visible:bg-surface";

/**
 * Menú ⋮ de una tarjeta (publicación del muro, vecino…). Cada opción con panel lo abre a lo ancho de
 * la tarjeta, así nada se descuadra en el celular. Se cierra con Esc, al tocar fuera o al elegir, y el
 * foco va al panel abierto (quien usa lector de pantalla sabe dónde quedó).
 */
export function ActionMenu({ label, actions, className = "absolute top-2 right-2" }: Props) {
  const [open, setOpen] = useState(false);
  const [panelId, setPanelId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const menuId = useId();
  // * Si la opción abierta deja de estar disponible (ej: ya no quedan fotos), el panel se cierra solo.
  const panel = actions.find((action) => action.id === panelId && action.panel !== undefined);

  useDismiss(open, rootRef, (byKey) => {
    setOpen(false);
    if (byKey) buttonRef.current?.focus();
  });

  useEffect(() => {
    if (panelId) panelRef.current?.focus();
  }, [panelId]);

  if (!actions.length) return null;

  function choose(id: string) {
    setOpen(false);
    setPanelId(id);
  }

  function closePanel() {
    setPanelId(null);
    buttonRef.current?.focus();
  }

  return (
    <>
      <div ref={rootRef} className={className}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={label}
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground active:scale-95 motion-reduce:active:scale-100"
        >
          <MoreVerticalIcon className="h-5 w-5" />
        </button>
        <ul
          id={menuId}
          hidden={!open}
          className="absolute top-full right-0 z-20 mt-1 w-max max-w-[calc(100vw-2rem)] min-w-56 overflow-hidden rounded-2xl border border-border bg-background py-1 shadow-lg"
        >
          {actions.map((action, index) => {
            const className = action.destructive ? `${itemClass} text-danger` : itemClass;
            // * Una línea separa las que quitan o borran de las demás.
            const separated = index > 0 && Boolean(action.destructive) !== Boolean(actions[index - 1]?.destructive);
            return (
              <li key={action.id} className={separated ? "mt-1 border-t border-border pt-1" : undefined}>
                {action.download ? (
                  // * Un enlace común: el de Next precargaría el archivo.
                  <a href={action.href} download onClick={() => setOpen(false)} className={className}>
                    {action.label}
                  </a>
                ) : action.href ? (
                  <Link
                    href={action.href}
                    // * Next conserva la página al salir: sin cerrarlo, al volver (ej: de Editar) seguía abierto.
                    onClick={() => setOpen(false)}
                    data-destructive={action.destructive || undefined}
                    className={className}
                  >
                    {action.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => choose(action.id)}
                    data-destructive={action.destructive || undefined}
                    className={className}
                  >
                    {action.label}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {panel && (
        <section
          ref={panelRef}
          tabIndex={-1}
          aria-label={panel.label}
          className="space-y-3 rounded-2xl border border-border bg-background p-3 text-sm outline-none"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{panel.label}</p>
            <button
              type="button"
              onClick={closePanel}
              aria-label="Cerrar"
              className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition hover:bg-surface"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
          {/* * Guardado con éxito, el panel se cierra (`FormMessage` y `ActionForm` lo piden). */}
          <CloseOnSuccess onClose={closePanel}>{panel.panel}</CloseOnSuccess>
        </section>
      )}
    </>
  );
}
