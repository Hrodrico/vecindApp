type Props = {
  /** Visitas que siguen dentro con el plazo vencido. */
  overdue: number;
  /** Visitas cuyo plazo vence pronto. */
  soon: number;
  /** Texto de acción bajo el resumen (ej: qué debe hacer conserjería). */
  hint?: string;
};

/**
 * Aviso de plazos de visitas: por vencer (avisar a la vivienda) y vencidos (la administración decide
 * si se extiende, se multa o se pide que se retire). Sin plazos por atender, no muestra nada.
 */
export function StayAlert({ overdue, soon, hint }: Props) {
  if (!overdue && !soon) return null;
  const parts = [
    overdue ? (overdue === 1 ? "1 visita con el plazo vencido" : `${overdue} visitas con el plazo vencido`) : "",
    soon ? (soon === 1 ? "1 por vencer" : `${soon} por vencer`) : "",
  ].filter(Boolean);
  return (
    <p role="alert" className="rounded-2xl border border-danger bg-background p-3 text-sm">
      <span className="font-semibold text-danger">{parts.join(" · ")}.</span>
      {hint && ` ${hint}`}
    </p>
  );
}
