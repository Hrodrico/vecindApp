import type { ReactNode } from "react";
type Props = {
  label: string;
  /** Ya formateado: "38", "72 %", "2,5 días". */
  value: string;
  /** Debajo: la comparación o de dónde sale (ej: "12 % más que noviembre"). */
  detail?: string;
  /** Arriba a la derecha (ej: la estrella de favoritos). */
  action?: ReactNode;
  /** Id de la tarjeta, para llegar a ella con un enlace (ej: desde el inicio). */
  anchorId?: string;
};

/**
 * * Un número destacado con su etiqueta, en tarjeta. La etiqueta en negrita, como los datos de una ficha. Centrado en
 * * su alto: junto a un anillo, la tarjeta se estira hasta su altura.
 */
export function StatTile({ label, value, detail, action, anchorId }: Props) {
  return (
    <div
      id={anchorId}
      className="flex scroll-mt-24 flex-col justify-center gap-1 rounded-2xl border border-border bg-background p-4"
    >
      <dt className="flex items-start justify-between gap-2 text-sm font-semibold">
        <span>{label}</span>
        {action}
      </dt>
      <dd className="text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
      {detail && <dd className="text-sm text-muted">{detail}</dd>}
    </div>
  );
}
