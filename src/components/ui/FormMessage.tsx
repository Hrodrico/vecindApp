type Props = {
  /** Resultado de la acción. `idle` no muestra nada; `error` es alerta; cualquier otro (éxito, "Subiendo…") es estado. */
  state: { status: string; message?: string };
  /** `inline`: texto bajo el formulario. `boxed`: caja con borde, sobre una lista (ej: al liberar una reserva). */
  variant?: "inline" | "boxed";
  /** Texto chico, ej: dentro de una tarjeta. */
  small?: boolean;
  /** Reserva el alto de una línea aunque no haya mensaje: el botón de abajo no salta al aparecer. */
  reserveSpace?: boolean;
};

/**
 * Resultado de un formulario, igual en toda la app: el error se anuncia de inmediato (alert) y en rojo
 * (token danger); el éxito, con cortesía (status) y en el color principal. El contenedor `aria-live`
 * siempre está, así el lector de pantalla no se pierde el primer mensaje.
 */
export function FormMessage({ state, variant = "inline", small = false, reserveSpace = false }: Props) {
  const error = state.status === "error";
  const visible = state.status !== "idle" && Boolean(state.message);
  const tone = error ? "text-danger" : "text-primary";
  const box = variant === "boxed" ? `rounded-2xl border p-3 ${error ? "border-danger" : "border-primary"}` : "";

  return (
    <div aria-live="polite" className={reserveSpace ? "min-h-6" : undefined}>
      {visible && (
        <p
          role={error ? "alert" : "status"}
          className={`font-semibold ${small || variant === "boxed" ? "text-sm" : ""} ${tone} ${box}`}
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
