import { PendingLink } from "@/components/ui/PendingNavigation";

export type ShiftDistributionRow = {
  id: string;
  name: string;
  /** Ej: "Reemplazo"; sin valor, no se menciona. */
  note?: string;
  shifts: number;
  day: number;
  night: number;
  /** "179 h": redondeadas, para que la fila quepa en un celular. */
  hours: string;
  /** Parte de las horas del mes, de 0 a 100: el largo de la barra. */
  share: number;
  /** Los turnos solo de esta persona; sin valor, ya se están viendo. */
  href?: string;
};

type Props = {
  /** "Conserje" o "Guardia". */
  nameLabel: string;
  /** Nombre de la tabla para el lector de pantalla. */
  caption: string;
  rows: ShiftDistributionRow[];
  /** Con un solo turno de 24 horas no hay día ni noche. */
  showNight: boolean;
};

const numberCell = "py-2 pl-3 text-right align-top whitespace-nowrap tabular-nums";

/** Cómo se repartieron los turnos del mes: una fila por persona, con una barra para compararlas de un vistazo. */
export function ShiftDistribution({ nameLabel, caption, rows, showNight }: Props) {
  return (
    <div className="rounded-2xl border border-border bg-background px-4 py-2">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-muted">
            <th scope="col" className="py-2 text-left font-medium">
              {nameLabel}
            </th>
            <th scope="col" className={`${numberCell} font-medium`}>
              Turnos
            </th>
            {showNight && (
              <th scope="col" className={`${numberCell} font-medium`}>
                Día / noche
              </th>
            )}
            <th scope="col" className={`${numberCell} font-medium`}>
              Horas
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border">
              <th scope="row" className="py-2 text-left align-top font-normal sm:w-1/2">
                {row.href ? (
                  <PendingLink href={row.href} className="font-semibold text-primary underline">
                    {row.name}
                  </PendingLink>
                ) : (
                  <span className="font-semibold">{row.name}</span>
                )}
                {row.note && <span className="block text-muted">{row.note}</span>}
                <span aria-hidden className="mt-1.5 block h-2 rounded-full bg-primary/15">
                  <span
                    className="block h-full rounded-full bg-primary forced-colors:bg-[CanvasText]"
                    style={{ width: `${Math.max(2, row.share)}%` }}
                  />
                </span>
              </th>
              <td className={numberCell}>{row.shifts}</td>
              {showNight && (
                <td className={numberCell}>
                  {row.day} / {row.night}
                </td>
              )}
              <td className={numberCell}>{row.hours}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
