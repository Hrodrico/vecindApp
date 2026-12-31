"use client";

import { DayPicker, type CaptionLabelProps, type ClassNames } from "@daypicker/react";
import { es } from "@daypicker/react/locale/es";
import { createContext, useContext, useState } from "react";
import { parseDateValue } from "@/lib/datetime";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { MonthGrid } from "./MonthGrid";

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
  /**
   * * El botón toca 44 px, pero el círculo que se ve mide 40: el borde transparente de 2 px deja aire entre días
   * * vecinos (el elegido y hoy no se tocan) y el anillo de foco se dibuja dentro de ese borde, sin salirse. En alto
   * * contraste un borde transparente se vería: va del color del fondo, y el de hoy, del texto.
   */
  day_button:
    "mx-auto grid h-11 w-11 place-items-center rounded-full border-2 border-transparent bg-clip-padding forced-colors:border-[Canvas] text-base transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
  selected:
    "[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
  today:
    "[&>button]:font-bold [&>button]:inset-ring-1 [&>button]:inset-ring-primary forced-colors:[&>button]:border-[CanvasText]",
  outside: "[&>button]:text-muted [&>button]:opacity-70",
  disabled: "[&>button]:cursor-not-allowed [&>button]:opacity-30 [&>button]:hover:bg-transparent",
  hidden: "invisible",
};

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
        shown={{ year: month.getFullYear(), month: month.getMonth() }}
        selected={{ year: month.getFullYear(), month: month.getMonth() }}
        min={min}
        max={max}
        onChoose={(chosen) => {
          setMonth(new Date(chosen.year, chosen.month, 1, 12));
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
