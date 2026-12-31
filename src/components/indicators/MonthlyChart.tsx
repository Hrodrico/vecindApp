"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useChartSelection } from "./useChartSelection";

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
  /** En el globo, contra el mes anterior: "+12 % vs octubre", "Mes en curso". */
  change?: string;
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
  /** Arriba a la derecha (ej: la estrella de favoritos). */
  action?: ReactNode;
};

const WIDTH = 360;
const HEIGHT = 140;
const LABELS = 18;
const GAP = 6;
/** Separación en px entre el globo y la barra. */
const TIP_GAP = 6;

/**
 * * Barras de los últimos meses, en SVG propio con los colores del tema (sin librería). El mes en curso va en el
 * * color principal y los cerrados más claros. Cada barra muestra su globo con el mes, el valor y el cambio contra el
 * * anterior: con el mouse al pasar, en el celular al tocarla y con el teclado con las flechas. "Ver como tabla"
 * * muestra los mismos números, para el lector de pantalla y para copiarlos.
 */
export function MonthlyChart({ id, title, description, points, currentLabel, summary, action }: Props) {
  const { active, rootRef, mark, focusProps } = useChartSelection(points.length, points.length - 1);
  const max = Math.max(1, ...points.map((point) => point.value ?? 0));
  const slot = WIDTH / Math.max(1, points.length);
  const barWidth = Math.max(4, slot - GAP);
  const area = HEIGHT - LABELS;
  const barHeight = (value: number | null) => (value ? Math.max(2, (value / max) * (area - 4)) : 0);
  const selected = active === null ? null : points[active];
  const tipRef = useRef<HTMLDivElement>(null);
  // * En una barra alta el globo no cabe encima (taparía la frase de resumen): va al lado, hacia el centro.
  const [beside, setBeside] = useState(false);
  const selectedTop = selected ? (area - barHeight(selected.value)) / HEIGHT : 0;
  useLayoutEffect(() => {
    const root = rootRef.current;
    const tip = tipRef.current;
    if (!root || !tip) return;
    setBeside(selectedTop * root.clientHeight - TIP_GAP < tip.offsetHeight);
  }, [active, selectedTop, rootRef]);
  const leftHalf = active !== null && active < points.length / 2;
  return (
    <figure
      aria-labelledby={`${id}-titulo`}
      className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4"
    >
      <figcaption className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`${id}-titulo`} className="font-semibold">
            {title}
          </h3>
          {description && <p className="text-sm text-muted">{description}</p>}
          <p className="mt-1 text-sm">{summary}</p>
        </div>
        {action}
      </figcaption>
      <div ref={rootRef} className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`${title}: ${summary}`}
          aria-describedby={`${id}-ayuda`}
          className="h-auto w-full touch-manipulation rounded-md outline-offset-4"
          {...focusProps}
        >
          <line x1={0} x2={WIDTH} y1={area} y2={area} className="stroke-border" strokeWidth={1} />
          {points.map((point, index) => {
            const height = barHeight(point.value);
            const x = index * slot + GAP / 2;
            const current = index === points.length - 1;
            const highlighted = active === null ? current : active === index;
            return (
              <g key={point.month} data-current={current || undefined} data-active={active === index || undefined}>
                <rect
                  x={x}
                  y={area - height}
                  width={barWidth}
                  height={height}
                  rx={3}
                  className={`transition-[fill] motion-reduce:transition-none ${highlighted ? "fill-primary" : "fill-primary/35"}`}
                />
                <text
                  x={x + barWidth / 2}
                  y={HEIGHT - 4}
                  textAnchor="middle"
                  // * En unidades del dibujo, que en el celular se achica: así los meses quedan en 11 px o más.
                  className={`text-[14px] sm:text-[11px] ${current || active === index ? "fill-foreground font-semibold" : "fill-muted"}`}
                >
                  {point.label}
                </text>
                {/* * Zona para el mouse y el dedo: toda la columna, más grande que la barra. */}
                <rect
                  x={index * slot}
                  y={0}
                  width={slot}
                  height={HEIGHT}
                  className="cursor-pointer fill-transparent"
                  {...mark(index)}
                />
              </g>
            );
          })}
        </svg>
        <p id={`${id}-ayuda`} className="sr-only">
          Usa las flechas para recorrer los meses.
        </p>
        {/* * Lo que dice el globo también lo lee el lector de pantalla al moverse con las flechas. */}
        <div aria-live="polite" className="sr-only">
          {selected && `${selected.longLabel}: ${selected.display}. ${selected.change ?? ""}`}
        </div>
        {selected && active !== null && (
          <div
            ref={tipRef}
            aria-hidden
            data-placement={beside ? "beside" : "above"}
            className={`pointer-events-none absolute z-10 w-max max-w-48 rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-background shadow-lg forced-colors:border ${
              beside
                ? leftHalf
                  ? ""
                  : "-translate-x-full"
                : `-translate-y-full ${active < 2 ? "" : active > points.length - 3 ? "-translate-x-full" : "-translate-x-1/2"}`
            }`}
            style={
              beside
                ? {
                    left: `calc(${(((leftHalf ? active + 1 : active) * slot) / WIDTH) * 100}% ${leftHalf ? "+" : "-"} ${TIP_GAP}px)`,
                    top: `${selectedTop * 100}%`,
                  }
                : {
                    left: `${((active < 2 ? active * slot : active > points.length - 3 ? (active + 1) * slot : active * slot + slot / 2) / WIDTH) * 100}%`,
                    top: `calc(${selectedTop * 100}% - ${TIP_GAP}px)`,
                  }
            }
          >
            <p className="font-semibold first-letter:uppercase">{selected.longLabel}</p>
            <p className="tabular-nums">{selected.display}</p>
            {selected.change && <p className="opacity-80">{selected.change}</p>}
          </div>
        )}
      </div>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary">Ver como tabla</summary>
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
