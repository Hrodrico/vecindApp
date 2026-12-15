"use client";

import { DayPicker, type CaptionLabelProps, type ClassNames } from "@daypicker/react";
import { es } from "@daypicker/react/locale/es";
import { createContext, useContext, useState } from "react";
import { parseDateValue } from "@/lib/datetime";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons";

type Props = {
  /** Día elegido, "AAAA-MM-DD" (vacío: ninguno). */
  value: string;
  onSelect: (value: string) => void;
  /** Primer y último día que se pueden elegir, "AAAA-MM-DD". */
  min?: string;
  max?: string;
  /** Hoy en la zona del condominio, "AAAA-MM-DD" (sin él, el del dispositivo). */
  today?: string;
  /** Lleva el foco al día elegido (o a hoy), para moverse con las flechas del teclado. */
  autoFocus?: boolean;
};

/** Un día del campo como fecha de JavaScript, a mediodía: así ningún cambio de horario lo mueve de día. */
export function dateOf(value: string | undefined): Date | undefined {
  const parts = value ? parseDateValue(value) : null;
  return parts ? new Date(parts.year, parts.month - 1, parts.day, 12) : undefined;
}

export function valueOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Hoy en el dispositivo, "AAAA-MM-DD". */
export function deviceToday(): string {
  return valueOf(new Date());
}

/**
 * * Las clases del tema para cada parte del calendario (sin el CSS de la librería). Los días tocan 44 px, la medida
 * * mínima en el celular; el elegido va con el color principal y hoy, con un anillo.
 */
const classNames: Partial<ClassNames> = {
  root: "select-none text-sm",
  months: "relative",
  month: "grid grid-cols-[auto_1fr_auto] items-center gap-y-2",
  month_caption: "flex justify-center text-base font-semibold",
  caption_label: "inline-block first-letter:uppercase",
  button_previous:
    "grid h-11 w-11 place-items-center rounded-full transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-primary aria-disabled:pointer-events-none aria-disabled:opacity-30",
  button_next:
    "grid h-11 w-11 place-items-center rounded-full transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-primary aria-disabled:pointer-events-none aria-disabled:opacity-30",
  chevron: "h-5 w-5",
  month_grid: "col-span-3 border-collapse",
  weekday: "h-8 w-11 text-xs font-semibold text-muted first-letter:uppercase",
  day: "p-0 text-center",
  day_button:
    "mx-auto grid h-11 w-11 place-items-center rounded-full text-base transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
  selected:
    "[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
  today: "[&>button]:font-bold [&>button]:ring-1 [&>button]:ring-primary [&>button]:ring-inset",
  outside: "[&>button]:text-muted [&>button]:opacity-70",
  disabled: "[&>button]:cursor-not-allowed [&>button]:opacity-30 [&>button]:hover:bg-transparent",
  hidden: "invisible",
};

/** Flechas del mes o del año: el mismo botón redondo de 44 px. */
const arrowClass =
  "grid h-11 w-11 place-items-center rounded-full transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-30";

const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat("es-CL", { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(2026, month, 1)))
    .replace(".", "")
    // * es-CL abrevia septiembre "sept": los 12, de tres letras.
    .slice(0, 3),
);
const pad = (n: number) => String(n).padStart(2, "0");

/** Lo que el título del mes necesita para abrir la grilla de meses (los componentes de la librería van fuera). */
const OpenMonths = createContext<() => void>(() => {});

/** El título del mes ("Diciembre 2026") es un botón: al tocarlo muestra los 12 meses. */
function MonthButton({ children, className }: CaptionLabelProps) {
  const open = useContext(OpenMonths);
  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={`Elegir el mes, ahora ${String(children)}`}
        className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className={className}>{children}</span>
        <ChevronDownIcon aria-hidden className="h-4 w-4 text-muted" />
      </button>
      {/* * Al cambiar de mes con las flechas, el lector de pantalla lo anuncia (como el título de la librería). */}
      <span role="status" aria-live="polite" className="sr-only">
        {children}
      </span>
    </>
  );
}

type MonthGridProps = {
  shown: Date;
  min?: string;
  max?: string;
  onChoose: (month: Date) => void;
};

/** Los 12 meses de un año, con flechas para el año: el mes que se ve, resaltado; los que quedan fuera, atenuados. */
function MonthGrid({ shown, min, max, onChoose }: MonthGridProps) {
  const [year, setYear] = useState(shown.getFullYear());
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
          const current = year === shown.getFullYear() && month === shown.getMonth();
          return (
            <button
              key={label}
              type="button"
              disabled={outside(month)}
              aria-pressed={current}
              // * El foco parte en el mes que se veía, para seguir con el teclado.
              autoFocus={current}
              onClick={() => onChoose(new Date(year, month, 1, 12))}
              className={`h-14 rounded-full text-base transition first-letter:uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-30 ${
                current ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-accent/15"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Chevron({ orientation, className }: { orientation?: "up" | "down" | "left" | "right"; className?: string }) {
  return orientation === "left" ? (
    <ChevronLeftIcon className={className} />
  ) : (
    <ChevronRightIcon className={className} />
  );
}

/**
 * Calendario de un mes, igual en toda la app, en español y con la semana desde el lunes.
 * ! Es el único archivo que importa la librería (`@daypicker/react`): si algún día hay que cambiarla, se cambia
 * ! aquí y en su test. Hacia afuera solo entran y salen fechas "AAAA-MM-DD", como las del resto de la app.
 */
export function Calendar({ value, onSelect, min, max, today, autoFocus }: Props) {
  const selected = dateOf(value);
  const from = dateOf(min);
  const to = dateOf(max);
  const now = dateOf(today) ?? dateOf(deviceToday())!;
  const start = selected ?? (to && now > to ? to : from && now < from ? from : now);
  const [month, setMonth] = useState(start);
  const [choosingMonth, setChoosingMonth] = useState(false);
  // * Al volver de la grilla de meses, el foco va al calendario (si se abrió con el foco ahí).
  const [returned, setReturned] = useState(false);

  if (choosingMonth) {
    return (
      <MonthGrid
        shown={month}
        min={min}
        max={max}
        onChoose={(chosen) => {
          setMonth(chosen);
          setChoosingMonth(false);
          setReturned(true);
        }}
      />
    );
  }
  return (
    <OpenMonths.Provider value={() => setChoosingMonth(true)}>
      <DayPicker
        mode="single"
        locale={es}
        weekStartsOn={1}
        navLayout="around"
        showOutsideDays
        fixedWeeks
        selected={selected}
        month={month}
        onMonthChange={setMonth}
        today={now}
        startMonth={from}
        endMonth={to}
        disabled={[...(from ? [{ before: from }] : []), ...(to ? [{ after: to }] : [])]}
        autoFocus={autoFocus || returned}
        onSelect={(date) => onSelect(date ? valueOf(date) : value)}
        classNames={classNames}
        components={{ Chevron, CaptionLabel: MonthButton }}
      />
    </OpenMonths.Provider>
  );
}
