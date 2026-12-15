"use client";

import { useCloseOnSuccess } from "@/components/ui/CloseOnSuccess";
import { useNotifyResult } from "@/components/ui/useNotifyResult";
import { WarningCircleFillIcon } from "./icons";

type Props = {
  /** Resultado de la acción. `idle` no muestra nada; `error` es alerta; `success` va a la notificación; otro (ej: "Subiendo…") es estado. */
  state: { status: string; message?: string };
  /** `inline`: texto bajo el formulario. `boxed`: caja con borde, sobre una lista (ej: al liberar una reserva). */
  variant?: "inline" | "boxed";
  /** Texto chico, ej: dentro de una tarjeta. */
  small?: boolean;
  /** Reserva el alto de una línea aunque no haya mensaje: el botón de abajo no salta al aparecer. */
  reserveSpace?: boolean;
};

/**
 * Resultado de un formulario, igual en toda la app:
 * - el éxito sale como notificación (ej: "Patente BBCC-12 agregada"), que se ve aunque el formulario
 *   quede fuera de pantalla;
 * - el error queda junto al formulario, como alerta y en rojo (token danger), donde se entiende qué corregir;
 * - el progreso (ej: "Subiendo foto 1 de 2…") también queda aquí, como estado;
 * - dentro de un `AddDisclosure` o de un panel del menú ⋮, el éxito lo cierra.
 * El contenedor `aria-live` siempre está, así el lector de pantalla no se pierde el primer mensaje.
 */
export function FormMessage({ state, variant = "inline", small = false, reserveSpace = false }: Props) {
  useNotifyResult(state);
  useCloseOnSuccess(state);

  const error = state.status === "error";
  const visible = state.status !== "idle" && state.status !== "success" && Boolean(state.message);
  const tone = error ? "text-danger" : "text-primary";
  const box = variant === "boxed" ? `rounded-2xl border p-3 ${error ? "border-danger" : "border-primary"}` : "";

  return (
    <div aria-live="polite" className={reserveSpace ? "min-h-6" : undefined}>
      {visible && (
        <p
          role={error ? "alert" : "status"}
          className={`font-semibold ${small || variant === "boxed" ? "text-sm" : ""} ${tone} ${box} ${error ? "flex items-start gap-1.5" : ""}`}
        >
          {error && <WarningCircleFillIcon className="mt-0.5 h-4.5 w-4.5 shrink-0" />}
          {state.message}
        </p>
      )}
    </div>
  );
}
