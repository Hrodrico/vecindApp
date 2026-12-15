"use client";

import { useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

/** Flechas del mes o del año: el mismo botón redondo de 44 px. */
export const arrowClass =
  "grid h-11 w-11 place-items-center rounded-full transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-30";

const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat("es-CL", { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(2026, month, 1)))
    .replace(".", "")
    // * es-CL abrevia septiembre "sept": los 12, de tres letras.
    .slice(0, 3),
);
const pad = (n: number) => String(n).padStart(2, "0");

/** Un mes: año y mes de 0 a 11, como en las fechas de JavaScript. */
export type MonthOf = { year: number; month: number };

type Props = {
  /** Mes en que parte el foco (y el año que se muestra). */
  shown: MonthOf;
  /** Mes elegido, resaltado con el color principal (sin él, ninguno). */
  selected?: MonthOf;
  /** Este mes, con un anillo como el de hoy en el calendario. */
  current?: MonthOf;
  /** Primer y último día que se pueden elegir, "AAAA-MM-DD": los meses que quedan fuera se atenúan. */
  min?: string;
  max?: string;
  onChoose: (month: MonthOf) => void;
};

const same = (a: MonthOf | undefined, year: number, month: number) => a?.year === year && a.month === month;

/** Los 12 meses de un año, con flechas para el año. La usan el calendario (al tocar el mes) y `MonthField`. */
export function MonthGrid({ shown, selected, current, min, max, onChoose }: Props) {
  const [year, setYear] = useState(shown.year);
  const outside = (month: number) =>
    (min !== undefined && `${year}-${pad(month + 1)}-31` < min) ||
    (max !== undefined && `${year}-${pad(month + 1)}-01` > max);
  const yearOutside = (y: number) =>
    (min !== undefined && `${y}-12-31` < min) || (max !== undefined && `${y}-01-01` > max);
  return (
    <div className="text-sm select-none" role="group" aria-label={`Meses de ${year}`}>
      <div className="mb-2 grid grid-cols-[auto_1fr_auto] items-center">
        <button
          type="button"
          aria-label="Año anterior"
          disabled={yearOutside(year - 1)}
          onClick={() => setYear(year - 1)}
          className={arrowClass}
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
        <p aria-live="polite" className="text-center text-base font-semibold">
          {year}
        </p>
        <button
          type="button"
          aria-label="Año siguiente"
          disabled={yearOutside(year + 1)}
          onClick={() => setYear(year + 1)}
          className={arrowClass}
        >
          <ChevronRightIcon className="h-5 w-5" />
        </button>
      </div>
      <div className="grid w-[19.25rem] max-w-full grid-cols-3 gap-1">
        {MONTHS.map((label, month) => {
          const chosen = same(selected, year, month);
          return (
            <button
              key={label}
              type="button"
              disabled={outside(month)}
              aria-pressed={chosen}
              // * El foco parte en el mes elegido o el que se veía, para seguir con el teclado.
              autoFocus={same(shown, year, month)}
              onClick={() => onChoose({ year, month })}
              className={`h-14 rounded-full text-base transition first-letter:uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-30 ${
                chosen ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-accent/15"
              } ${same(current, year, month) && !chosen ? "font-bold ring-1 ring-primary ring-inset" : ""}`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
