"use client";

import type { ReactNode } from "react";
import type { BreakdownItem } from "./BreakdownBars";
import { useChartSelection } from "./useChartSelection";

type Props = {
  id: string;
  title: string;
  description?: string;
  /** De la mayor a la menor; "Otras" al final, si se juntaron. */
  items: BreakdownItem[];
  emptyText: string;
  /** En el centro, ya formateado: "1.234". */
  totalDisplay: string;
  /** Bajo el total del centro: "ingresos", "avisos". */
  totalLabel: string;
  /** Arriba a la derecha (ej: la estrella de favoritos). */
  action?: ReactNode;
};

/**
 * * Los 4 colores de gráficos del tema, en orden: cada uno se distingue de sus vecinos en el anillo (también el
 * * último del primero), en modo claro y oscuro y con daltonismo. Una quinta parte, o "Otras", va en gris.
 */
const SLOTS = [
  { stroke: "stroke-chart-1", swatch: "bg-chart-1" },
  { stroke: "stroke-chart-2", swatch: "bg-chart-2" },
  { stroke: "stroke-chart-3", swatch: "bg-chart-3" },
  { stroke: "stroke-chart-4", swatch: "bg-chart-4" },
];
const OTHER = { stroke: "stroke-muted/50", swatch: "bg-muted/50 forced-colors:bg-[GrayText]" };
export const OTHER_KEY = "otras";

const RADIUS = 46;
const WIDTH = 16;
/** En el largo del anillo (100): la separación entre trozos, del color de la tarjeta. */
const GAP = 0.8;

/**
 * * Reparto en un anillo, para pocas partes que suman un total (tipos de visita, de aviso, especies). El centro dice
 * * el total y, al mirar un trozo o su fila de la leyenda (mouse, toque o flechas), su valor y su porcentaje. La
 * * leyenda escribe cada número, así no depende del color.
 */
export function DonutChart({ id, title, description, items, emptyText, totalDisplay, totalLabel, action }: Props) {
  const { active, rootRef, mark, focusProps } = useChartSelection(items.length, 0);
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const percent = (value: number) => (total ? Math.round((value / total) * 100) : 0);
  const shade = (item: BreakdownItem, index: number) =>
    item.key === OTHER_KEY || index >= SLOTS.length ? OTHER : SLOTS[index];
  const selected = active === null ? null : items[active];
  // * Dónde empieza cada trozo, en el largo del anillo (100).
  const starts = items.map((_, index) =>
    items.slice(0, index).reduce((sum, item) => sum + (total ? (item.value / total) * 100 : 0), 0),
  );
  return (
    <section
      aria-labelledby={`${id}-titulo`}
      className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4"
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`${id}-titulo`} className="font-semibold">
            {title}
          </h3>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        {action}
      </header>
      {total === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <div ref={rootRef} className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <svg
            viewBox="0 0 120 120"
            role="img"
            aria-label={`${title}: ${items.map((item) => `${item.label} ${percent(item.value)} %`).join(", ")}`}
            aria-describedby={`${id}-ayuda`}
            className="size-40 shrink-0 touch-manipulation rounded-full outline-offset-4"
            {...focusProps}
          >
            {items.map((item, index) => {
              const length = total ? (item.value / total) * 100 : 0;
              const offset = starts[index];
              const gap = items.length > 1 ? Math.min(GAP, length / 2) : 0;
              return (
                <circle
                  key={item.key}
                  data-active={active === index || undefined}
                  cx={60}
                  cy={60}
                  r={RADIUS}
                  pathLength={100}
                  fill="none"
                  strokeWidth={active === index ? WIDTH + 4 : WIDTH}
                  strokeDasharray={`${Math.max(0, length - gap)} ${100 - length + gap}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 60 60)"
                  className={`cursor-pointer transition-[stroke-width,opacity] motion-reduce:transition-none ${shade(item, index).stroke} ${
                    active !== null && active !== index ? "opacity-50" : ""
                  }`}
                  {...mark(index)}
                />
              );
            })}
            <text x={60} y={58} textAnchor="middle" className="fill-foreground font-bold tabular-nums" fontSize={18}>
              {selected ? `${percent(selected.value)} %` : totalDisplay}
            </text>
            <text x={60} y={74} textAnchor="middle" className="fill-muted" fontSize={9}>
              {selected
                ? selected.label.length > 16
                  ? `${selected.label.slice(0, 15)}…`
                  : selected.label
                : totalLabel}
            </text>
          </svg>
          <p id={`${id}-ayuda`} className="sr-only">
            Usa las flechas para recorrer las partes.
          </p>
          <div aria-live="polite" className="sr-only">
            {selected && `${selected.label}: ${selected.display}, ${percent(selected.value)} %`}
          </div>
          <ul className="flex w-full flex-col gap-1 text-sm">
            {items.map((item, index) => (
              <li
                key={item.key}
                data-active={active === index || undefined}
                className={`grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_3rem] items-center gap-2 rounded-md px-2 py-1 transition-colors motion-reduce:transition-none ${
                  active === index ? "bg-primary/10" : ""
                }`}
                {...mark(index)}
              >
                <span
                  aria-hidden
                  className={`size-3 rounded-full forced-color-adjust-none ${shade(item, index).swatch}`}
                />
                <span className="truncate">{item.label}</span>
                <span className="text-right tabular-nums">{item.display}</span>
                <span className="text-right text-muted tabular-nums">{percent(item.value)} %</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
