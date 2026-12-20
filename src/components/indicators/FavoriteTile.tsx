import Link from "next/link";
import { ChevronRightIcon } from "@/components/ui/icons";

type Props = {
  href: string;
  /** El área: "Solicitudes de mantención". */
  area: string;
  title: string;
  /** Ya formateado: "7", "78 %". */
  value: string;
  detail?: string;
  /** Las barras de los 12 meses; la última, el mes en curso, en el color principal. */
  bars?: (number | null)[];
};

/**
 * * Un indicador favorito en el inicio: compacto, con su número de ahora y, si es un gráfico por mes, sus barras en
 * * chico (solo de adorno: el número ya lo dice). Toda la tarjeta lleva a su gráfico en Indicadores.
 */
export function FavoriteTile({ href, area, title, value, detail, bars }: Props) {
  const max = Math.max(1, ...(bars ?? []).map((bar) => bar ?? 0));
  return (
    <Link
      href={href}
      className="flex h-full flex-col gap-1 rounded-2xl border border-border bg-surface p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.98] active:shadow-none motion-reduce:transform-none"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-muted">{area}</span>
        <ChevronRightIcon aria-hidden className="h-4 w-4 shrink-0 text-muted" />
      </span>
      <span className="font-semibold">{title}</span>
      <span className="text-2xl font-bold tracking-tight tabular-nums">{value}</span>
      {detail && <span className="text-sm text-muted">{detail}</span>}
      {bars && bars.length > 0 && (
        <svg
          aria-hidden
          viewBox={`0 0 ${bars.length * 8} 24`}
          className="mt-auto h-6 w-full pt-1"
          preserveAspectRatio="none"
        >
          {bars.map((bar, index) => {
            const height = bar ? Math.max(1.5, (bar / max) * 24) : 0;
            return (
              <rect
                key={index}
                x={index * 8 + 1}
                y={24 - height}
                width={6}
                height={height}
                rx={1.5}
                className={index === bars.length - 1 ? "fill-primary" : "fill-primary/35"}
              />
            );
          })}
        </svg>
      )}
    </Link>
  );
}
