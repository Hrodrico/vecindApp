"use client";

import { DayPicker, type ClassNames } from "@daypicker/react";
import { es } from "@daypicker/react/locale/es";
import { parseDateValue } from "@/lib/datetime";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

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
  month_caption: "text-center text-base font-semibold",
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
  return (
    <DayPicker
      mode="single"
      locale={es}
      weekStartsOn={1}
      navLayout="around"
      showOutsideDays
      fixedWeeks
      selected={selected}
      defaultMonth={start}
      today={now}
      startMonth={from}
      endMonth={to}
      disabled={[...(from ? [{ before: from }] : []), ...(to ? [{ after: to }] : [])]}
      autoFocus={autoFocus}
      onSelect={(date) => onSelect(date ? valueOf(date) : value)}
      classNames={classNames}
      components={{ Chevron }}
    />
  );
}
