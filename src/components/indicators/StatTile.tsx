type Props = {
  label: string;
  /** Ya formateado: "38", "72 %", "2,5 días". */
  value: string;
  /** Debajo: la comparación o de dónde sale (ej: "12 % más que noviembre"). */
  detail?: string;
};

/**
 * * Un número destacado con su etiqueta, en tarjeta. La etiqueta en negrita, como los datos de una ficha. Centrado en
 * * su alto: junto a un anillo, la tarjeta se estira hasta su altura.
 */
export function StatTile({ label, value, detail }: Props) {
  return (
    <div className="flex flex-col justify-center gap-1 rounded-2xl border border-border bg-background p-4">
      <dt className="text-sm font-semibold">{label}</dt>
      <dd className="text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
      {detail && <dd className="text-sm text-muted">{detail}</dd>}
    </div>
  );
}
