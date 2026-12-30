import {
  monthLabel,
  percentChange,
  topUnits,
  type IndicatorData,
  type IndicatorDetailArea,
  type IndicatorUnitMetric,
} from "@/lib/indicators";
import { OTHER_KEY } from "@/components/indicators/DonutChart";
import type { BreakdownView, ChartView, IndicatorContext, RankingView } from "./view-types";

export const weekdayLabels = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function formatters(locale: string) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const pesos = new Intl.NumberFormat(locale, { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
  return {
    count: (value: number) => number.format(value),
    percent: (value: number) => `${number.format(value)} %`,
    pesos: (value: number) => pesos.format(value),
    hours: (value: number) => `${decimal.format(value)} h`,
    days: (value: number) => `${decimal.format(value)} ${value === 1 ? "día" : "días"}`,
  };
}

/** Frase del gráfico: el mes en curso y la comparación con el anterior. */
function chartSummary(values: (number | null)[], format: (value: number) => string, months: string[], locale: string) {
  const current = values[values.length - 1];
  const previous = values[values.length - 2];
  const previousName = monthLabel(months[months.length - 2], locale, "long").split(" ")[0];
  if (current === null || current === undefined) return "Sin datos este mes.";
  const base = `Este mes: ${format(current)}`;
  if (previous === null || previous === undefined) return `${base}.`;
  return `${base} (${previousName}: ${format(previous)}).`;
}

/**
 * * El globo de cada barra: contra el mes anterior, en % o, si el valor ya es un porcentaje, en puntos (de 40 % a
 * * 44 % son 4 puntos, no un 10 %). El mes en curso no se compara: aún no termina.
 */
function pointChange(
  values: (number | null)[],
  index: number,
  months: string[],
  locale: string,
  percentValues: boolean,
): string | undefined {
  if (index === values.length - 1) return "Mes en curso";
  const current = values[index];
  const previous = index > 0 ? values[index - 1] : null;
  if (current === null || previous === null || previous === undefined) return undefined;
  const name = monthLabel(months[index - 1], locale, "long").split(" ")[0];
  if (current === previous) return `Igual que ${name}`;
  const sign = current > previous ? "+" : "−";
  if (percentValues) {
    const diff = Math.abs(current - previous);
    return `${sign}${Math.round(diff)} ${Math.round(diff) === 1 ? "punto" : "puntos"} vs ${name}`;
  }
  const change = percentChange(current, previous);
  return change === null ? `${name}: 0` : `${sign}${Math.abs(change)} % vs ${name}`;
}

export function chart(
  id: string,
  title: string,
  values: (number | null)[],
  format: (value: number) => string,
  ctx: IndicatorContext,
  description?: string,
  percentValues = false,
): ChartView {
  return {
    id,
    title,
    description,
    summary: chartSummary(values, format, ctx.months, ctx.locale),
    points: ctx.months.map((month, index) => ({
      month,
      label: monthLabel(month, ctx.locale),
      longLabel: monthLabel(month, ctx.locale, "long"),
      value: values[index],
      display: values[index] === null ? "Sin datos" : format(values[index] as number),
      change: pointChange(values, index, ctx.months, ctx.locale, percentValues),
    })),
  };
}

/** El último mes cerrado contra el anterior, para el detalle de un número destacado. */
export function comparedText(current: number, previous: number, months: string[], locale: string): string | undefined {
  const change = percentChange(current, previous);
  if (change === null) return undefined;
  const name = monthLabel(months[months.length - 3], locale, "long").split(" ")[0];
  if (change === 0) return `Igual que ${name}`;
  return `${Math.abs(change)} % ${change > 0 ? "más" : "menos"} que ${name}`;
}

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Partes que caben en un anillo: con más, las menores se juntan en "Otras". */
const DONUT_PARTS = 5;

/**
 * * Reparto en anillo: de la mayor a la menor y, si son más de 5, las 4 mayores y "Otras" con el resto (un anillo
 * * con muchos trozos no se lee).
 */
export function donut(
  view: Omit<BreakdownView, "donut">,
  totalLabel: string,
  format: (value: number) => string,
): BreakdownView {
  const sorted = view.items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  const items =
    sorted.length > DONUT_PARTS
      ? [
          ...sorted.slice(0, DONUT_PARTS - 1),
          (() => {
            const value = sum(sorted.slice(DONUT_PARTS - 1).map((item) => item.value));
            return { key: OTHER_KEY, label: "Otras", value, display: format(value) };
          })(),
        ]
      : sorted;
  return { ...view, items, donut: { totalDisplay: format(sum(items.map((item) => item.value))), totalLabel } };
}

export function ranking(
  data: IndicatorData,
  ctx: IndicatorContext,
  id: string,
  title: string,
  valueLabel: string,
  metric: IndicatorUnitMetric,
  area: IndicatorDetailArea,
): RankingView {
  const from = data.detailFrom[area];
  const months = from ? ctx.months.filter((month) => month >= from) : ctx.months;
  const count = formatters(ctx.locale).count;
  return {
    id,
    title,
    valueLabel,
    rows: topUnits(data.units, metric, months).map((row) => ({
      unitId: row.unitId,
      label: ctx.unitLabels.get(row.unitId) ?? "Vivienda",
      display: count(row.value),
    })),
    note:
      from && from > ctx.months[0]
        ? `Detalle por vivienda desde ${monthLabel(from, ctx.locale, "long")}: lo anterior se borró según los plazos de conservación.`
        : undefined,
  };
}
