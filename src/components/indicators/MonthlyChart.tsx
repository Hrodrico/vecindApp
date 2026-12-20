export type ChartPoint = {
  /** "AAAA-MM-01": clave estable de la barra. */
  month: string;
  /** Bajo la barra: "dic". */
  label: string;
  /** En la tabla: "diciembre 2026". */
  longLabel: string;
  value: number | null;
  /** Ya formateado: "1.234", "45 %", "$ 120.000"; "Sin datos" si no hay. */
  display: string;
};

type Props = {
  id: string;
  title: string;
  /** Qué se cuenta, bajo el título (ej: "Sin las canceladas"). */
  description?: string;
  points: ChartPoint[];
  /** El último es el mes en curso: se destaca. */
  currentLabel: string;
  /** Lo que dice el gráfico en una frase, para el lector de pantalla y bajo el título. */
  summary: string;
};

const WIDTH = 360;
const HEIGHT = 140;
const LABELS = 18;
const GAP = 6;

/**
 * * Barras de los últimos meses, en SVG propio con los colores del tema (sin librería). El mes en curso va en el
 * * color principal y los cerrados más claros. "Ver como tabla" muestra los mismos números, para el lector de
 * * pantalla y para copiarlos.
 */
export function MonthlyChart({ id, title, description, points, currentLabel, summary }: Props) {
  const max = Math.max(1, ...points.map((point) => point.value ?? 0));
  const slot = WIDTH / Math.max(1, points.length);
  const barWidth = Math.max(4, slot - GAP);
  const area = HEIGHT - LABELS;
  return (
    <figure aria-labelledby={`${id}-titulo`} className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <figcaption>
        <h3 id={`${id}-titulo`} className="font-semibold">
          {title}
        </h3>
        {description && <p className="text-sm text-muted">{description}</p>}
        <p className="mt-1 text-sm">{summary}</p>
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${title}: ${summary}`} className="h-36 w-full">
        <line x1={0} x2={WIDTH} y1={area} y2={area} className="stroke-border" strokeWidth={1} />
        {points.map((point, index) => {
          const height = point.value ? Math.max(2, (point.value / max) * (area - 4)) : 0;
          const x = index * slot + GAP / 2;
          const current = index === points.length - 1;
          return (
            <g key={point.month} data-current={current || undefined}>
              <rect
                x={x}
                y={area - height}
                width={barWidth}
                height={height}
                rx={3}
                className={current ? "fill-primary" : "fill-primary/35"}
              >
                <title>{`${point.longLabel}: ${point.display}`}</title>
              </rect>
              <text
                x={x + barWidth / 2}
                y={HEIGHT - 4}
                textAnchor="middle"
                className={current ? "fill-foreground font-semibold" : "fill-muted"}
                fontSize={10}
              >
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-primary">Ver como tabla</summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className="py-1 font-medium">
                Mes
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {title}
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((point, index) => (
              <tr key={point.month} className="border-t border-border">
                <th scope="row" className="py-1 text-left font-normal">
                  {point.longLabel}
                  {index === points.length - 1 && <span className="text-muted"> ({currentLabel})</span>}
                </th>
                <td className="py-1 text-right tabular-nums">{point.display}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
