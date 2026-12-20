type Props = {
  title: string;
  /** Encabezado de la columna del número (ej: "Reservas"). */
  valueLabel: string;
  rows: { unitId: string; label: string; display: string }[];
  /** Desde cuándo hay detalle (lo anterior se borró por plazo de conservación). */
  note?: string;
  emptyText: string;
};

/** Viviendas que más usan algo (solo para la administración): una tabla corta, sin datos de las personas. */
export function UnitRanking({ title, valueLabel, rows, note, emptyText }: Props) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-border bg-background p-4">
      <h3 className="font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className="py-1 font-medium">
                Vivienda
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {valueLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.unitId} className="border-t border-border">
                <th scope="row" className="py-1 text-left font-normal">
                  {row.label}
                </th>
                <td className="py-1 text-right tabular-nums">{row.display}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {note && <p className="text-xs text-muted">{note}</p>}
    </section>
  );
}
