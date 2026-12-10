"use client";

import { useLayoutEffect, useOptimistic, useRef, type ReactNode } from "react";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { useResultAction } from "@/components/ui/useNotifyResult";
import { ChevronDownIcon, ChevronUpIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/Spinner";
import { useReorderAnimation } from "./useReorderAnimation";

export type ReorderItem = {
  key: string;
  /** Para las flechas ("Subir a Ana") y el aviso al lector de pantalla ("Ana subido"). */
  name: string;
  /** Lo que va a la izquierda de las flechas (nombre y datos). */
  summary: ReactNode;
  /** Lo que va debajo (ej: el panel para editar). */
  details?: ReactNode;
};

type Props = {
  items: ReorderItem[];
  /** Server Action que recibe `id` y `offset` (-1 sube, 1 baja). */
  action: ResultAction;
  className?: string;
  /** Clases de la fila (contenido y flechas), ej: el espacio a la derecha para el botón de editar. */
  rowClassName?: string;
};

type Move = { key: string; offset: -1 | 1 };

// * Borde del botón secundario (`muted/70`): con el de los campos, las flechas se veían más tenues que el lápiz.
const iconButton =
  "inline-flex h-11 w-11 items-center justify-center rounded-full border border-muted/70 transition hover:border-primary disabled:opacity-40 aria-disabled:cursor-wait";

/** El orden con `key` movido una posición (si no se sale de la lista). */
function moved(keys: string[], { key, offset }: Move): string[] {
  const from = keys.indexOf(key);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= keys.length) return keys;
  const next = [...keys];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/**
 * Lista que se ordena con flechas subir y bajar, guardando cada cambio en el servidor (ej: los contactos
 * del directorio). El elemento se mueve al tocar, sin esperar la respuesta (`useOptimistic`): se desliza a
 * su lugar y queda resaltado (`useReorderAnimation`), sin notificación. Mientras se guarda, la flecha tocada
 * muestra un círculo de carga y ninguna se puede volver a tocar; si falla, vuelve a su lugar y se notifica.
 */
export function ReorderList({ items, action, className, rowClassName }: Props) {
  const listRef = useRef<HTMLUListElement>(null);
  const last = useRef<Move | null>(null);
  const refocus = useRef(false);
  // * Candado del clic: un doble clic rápido llega antes de que React pinte `pending`.
  const busy = useRef(false);
  const keys = items.map((item) => item.key);
  const [view, applyMove] = useOptimistic({ keys, moving: null as Move | null }, (current, move: Move) => ({
    keys: moved(current.keys, move),
    moving: move,
  }));
  const [state, formAction, pending] = useResultAction(
    async (prev: ActionResult, formData: FormData): Promise<ActionResult> => {
      const move = { key: String(formData.get("id")), offset: Number(formData.get("offset")) as -1 | 1 };
      last.current = move;
      refocus.current = true;
      applyMove(move);
      let result: ActionResult;
      try {
        result = await action(prev, formData);
      } finally {
        busy.current = false;
      }
      const name = items.find((item) => item.key === move.key)?.name;
      return result.status === "success" && name
        ? { status: "success", message: `${name} ${move.offset < 0 ? "subido" : "bajado"}.` }
        : result;
    },
    idle,
    { errors: true, success: false },
  );
  useReorderAnimation(listRef, () => last.current?.key ?? null);

  // * Al moverse, el elemento cambia de lugar en la página y el navegador le quita el foco a la flecha:
  // * se le devuelve para seguir moviéndolo con el teclado.
  useLayoutEffect(() => {
    const move = last.current;
    const list = listRef.current;
    if (!refocus.current || !move || !list) return;
    refocus.current = false;
    if (list.contains(document.activeElement)) return;
    const buttons = [...list.querySelectorAll<HTMLButtonElement>(`[data-reorder-key="${move.key}"] button`)];
    const same = buttons.find((button) => button.value === String(move.offset) && !button.disabled);
    if (document.activeElement === document.body) (same ?? buttons.find((button) => !button.disabled))?.focus();
  });

  const byKey = new Map(items.map((item) => [item.key, item]));
  const ordered = view.keys.map((key) => byKey.get(key)).filter((item) => item !== undefined);

  return (
    <>
      <ul ref={listRef} className={className} aria-busy={pending || undefined}>
        {ordered.map((item, index) => (
          // * relative: el botón de editar de quien usa la lista puede ir a la derecha de la fila (ej: el directorio).
          <li key={item.key} data-reorder-key={item.key} className="relative space-y-2 py-3 last:pb-0">
            {/* * Primero el contenido y luego las flechas; tras ellas, el botón de editar de quien usa la lista. */}
            <div className={`flex items-start gap-3 ${rowClassName ?? ""}`}>
              <div className="min-w-0 flex-1">{item.summary}</div>
              {/* * Con un solo elemento no hay nada que ordenar: sin flechas. */}
              {ordered.length > 1 && (
                <form action={formAction} className="flex shrink-0 gap-2">
                  <input type="hidden" name="id" value={item.key} />
                  {([-1, 1] as const).map((offset) => {
                    const edge = offset < 0 ? index === 0 : index === ordered.length - 1;
                    const saving = view.moving?.key === item.key && view.moving.offset === offset;
                    const Icon = offset < 0 ? ChevronUpIcon : ChevronDownIcon;
                    return (
                      <button
                        key={offset}
                        type="submit"
                        name="offset"
                        value={String(offset)}
                        className={iconButton}
                        aria-label={`${offset < 0 ? "Subir" : "Bajar"} a ${item.name}`}
                        disabled={edge}
                        // * aria-disabled y no disabled: una flecha deshabilitada perdería el foco del teclado.
                        aria-disabled={pending || undefined}
                        onClick={(event) => {
                          if (pending || busy.current) event.preventDefault();
                          else busy.current = true;
                        }}
                      >
                        {saving ? <Spinner className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                      </button>
                    );
                  })}
                </form>
              )}
            </div>
            {item.details}
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="sr-only">
        {state.status === "success" ? state.message : ""}
      </p>
    </>
  );
}
