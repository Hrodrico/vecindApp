type Props = {
  state: { status: "idle" } | { status: "error" | "success"; message: string };
  className?: string;
};

/**
 * Resultado de un formulario: el error se anuncia de inmediato (alert) y el éxito con cortesía (status).
 * El contenedor `aria-live` siempre está, así el lector de pantalla no se pierde el primer mensaje.
 */
export function FormMessage({ state, className = "" }: Props) {
  return (
    <div aria-live="polite" className={className}>
      {state.status !== "idle" && state.message && (
        <p role={state.status === "error" ? "alert" : "status"} className={state.status === "error" ? "font-semibold" : "font-semibold text-primary"}>
          {state.message}
        </p>
      )}
    </div>
  );
}
