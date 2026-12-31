"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useDismiss } from "@/components/ui/useDismiss";
import { Select } from "@/components/ui/Select";
import { Alert } from "@/components/ui/Alert";
import {
  BadgeIcon,
  ClockIcon,
  FingerprintIcon,
  QuestionCircleFillIcon,
  WarningTriangleIcon,
} from "@/components/ui/icons";
import { useShiftEnding } from "@/components/concierge/useShiftEnding";

type Option = { value: string; label: string };

/** Quién está de turno en la caseta (con el conserje de turno encendido). */
export type BoothShift = {
  /** Conserje de turno en este equipo; null si nadie se identificó. */
  name: string | null;
  /** Cuándo termina el turno (ISO) y la hora para mostrarla, ej: "08:00". */
  endsAt?: string;
  endsLabel?: string;
  /** Pantalla del turno, para identificarse. */
  href: string;
  /** Qué pasa sin identificarse, ej: "Lo que registres quedará como “Conserjería”, sin tu nombre". */
  unidentifiedText: string;
  /** Con la huella encendida, si quien está de turno aún no la registra: la pantalla para hacerlo. */
  fingerprintHref?: string;
};

type Props = {
  name: string;
  /** Lo que se muestra bajo el nombre: la vivienda actual o el perfil (personal sin vivienda). */
  subtitle: string;
  /** Viviendas de la persona. Con más de una, puede elegir con cuál usar la app. */
  units: Option[];
  currentUnitId?: string;
  /** Server Action que recibe `unitId`. */
  unitAction: (formData: FormData) => Promise<void>;
  /** Ruta que cierra la sesión (recibe un POST). */
  signOutHref: string;
  /** Mi Perfil: celular, patentes y preferencias. */
  profileHref: string;
  /** Guía de uso (/ayuda). */
  helpHref: string;
  /** Interruptor de modo oscuro (solo si el condominio define una paleta oscura). */
  themeToggle?: boolean;
  /** Cuenta de la caseta con alguien de turno: "Terminar mi turno" va primero (es lo que se hace al irse). */
  finishShiftAction?: () => Promise<void>;
  /** Cuenta de la caseta: el botón y el menú muestran primero a quien está de turno (o que nadie se identificó). */
  shift?: BoothShift;
  /** Si cerrar sesión tiene consecuencias para otros, se pide confirmar con esta pregunta y su detalle. */
  signOutWarning?: { title: string; text: string };
};

/** Iniciales para el círculo de la cuenta: primer nombre y primer apellido (las dos primeras palabras: "Rodrigo Raggi Palma" → "RR"). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toLocaleUpperCase("es"))
    .join("");
}

const selectClass = "h-11 w-full rounded-xl border border-control bg-surface px-3 text-sm";
const buttonClass =
  "min-h-11 w-full rounded-full px-4 text-sm font-semibold transition active:scale-95 motion-reduce:active:scale-100";

/**
 * Menú de la cuenta en el header: quién soy, Mi Perfil, con qué vivienda uso la app, modo oscuro y cerrar sesión.
 * En la caseta, el botón dice quién está de turno (la cuenta es compartida: eso es lo que importa), el menú parte
 * por el turno con "Terminar mi turno" y cerrar sesión pide confirmar: el siguiente conserje necesitaría el código
 * del correo de la caseta.
 */
export function AccountMenu({
  name,
  subtitle,
  units,
  currentUnitId,
  unitAction,
  signOutHref,
  profileHref,
  helpHref,
  themeToggle = false,
  finishShiftAction,
  shift,
  signOutWarning,
}: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // * Se cierra con Esc o al tocar fuera, como los demás menús.
  useDismiss(open, details, (byKey) => {
    details.current?.removeAttribute("open");
    if (byKey) details.current?.querySelector("summary")?.focus();
  });
  const close = () => details.current?.removeAttribute("open");
  const firstName = name.split(" ")[0];
  const ending = useShiftEnding(shift?.name ? shift.endsAt : undefined) && Boolean(shift?.endsLabel);

  return (
    <details
      ref={details}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) setConfirming(false);
      }}
      className="group/menu relative"
    >
      {shift ? (
        <BoothSummary shift={shift} account={name} subtitle={subtitle} ending={ending} />
      ) : (
        <summary
          aria-label={`Cuenta de ${name}, ${subtitle}`}
          className="flex h-9 cursor-pointer list-none items-center rounded-full border border-control bg-surface px-3 text-sm group-open/menu:border-transparent group-open/menu:bg-primary/12 group-open/menu:text-primary hover:border-primary [&::-webkit-details-marker]:hidden"
        >
          <span className="max-w-32 truncate">{firstName}</span>
        </summary>
      )}
      <div className="absolute top-full right-0 z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-2xl border border-border bg-background p-4 shadow-lg">
        {/* * Quién soy, con mis iniciales, y el enlace a Mi Perfil bajo el nombre. En la caseta, quién está de turno. */}
        <div className="flex flex-col items-center border-b border-border pb-3 text-center">
          {shift && !shift.name ? (
            <span
              aria-hidden
              className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-accent/30 text-accent-text"
            >
              <WarningTriangleIcon className="h-7 w-7" />
            </span>
          ) : (
            <span
              aria-hidden
              className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground"
            >
              {initials(shift?.name ?? name)}
            </span>
          )}
          {shift ? (
            <>
              <p className="font-semibold">{shift.name ?? "Nadie se identificó"}</p>
              <p className={`text-sm ${ending ? "font-semibold text-accent-text" : "text-muted"}`}>
                {shift.name ? shift.endsLabel && `De turno hasta las ${shift.endsLabel}` : shift.unidentifiedText}
              </p>
              <p className="mt-2 text-xs text-muted">Cuenta: {name}</p>
            </>
          ) : (
            <>
              <p className="font-semibold">{name}</p>
              <p className="text-sm text-muted">{subtitle}</p>
            </>
          )}
          <Link
            href={profileHref}
            onClick={close}
            className="mt-1 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Ver perfil
          </Link>
        </div>
        {units.length > 1 && (
          <form action={unitAction} onSubmit={close} className="space-y-2">
            <label className="block space-y-1 text-sm font-medium">
              <span>Vivienda</span>
              <Select name="unitId" defaultValue={currentUnitId} className={selectClass}>
                {units.map((unit) => (
                  <option key={unit.value} value={unit.value}>
                    {unit.label}
                  </option>
                ))}
              </Select>
            </label>
            <button type="submit" className={`${buttonClass} bg-primary text-primary-foreground`}>
              Cambiar de vivienda
            </button>
          </form>
        )}
        {finishShiftAction && (
          <form action={finishShiftAction} onSubmit={close}>
            <button type="submit" className={`${buttonClass} bg-primary text-primary-foreground`}>
              Terminar mi turno
            </button>
          </form>
        )}
        {shift?.name && shift.fingerprintHref && (
          <Link
            href={shift.fingerprintHref}
            onClick={close}
            className={`${buttonClass} flex items-center justify-center gap-2 border border-control hover:bg-surface`}
          >
            <FingerprintIcon className="h-5 w-5" />
            Registrar mi huella
          </Link>
        )}
        {shift && !shift.name && (
          <Link
            href={shift.href}
            onClick={close}
            className={`${buttonClass} flex items-center justify-center bg-primary text-primary-foreground`}
          >
            Identificarme
          </Link>
        )}
        <Link
          href={helpHref}
          onClick={close}
          className={`${buttonClass} flex items-center justify-center gap-2 border border-control hover:bg-surface`}
        >
          <QuestionCircleFillIcon aria-hidden className="h-5 w-5" />
          Ayuda
        </Link>
        {themeToggle && <ThemeToggle />}
        {confirming ? (
          <form
            method="post"
            action={signOutHref}
            onSubmit={close}
            className="space-y-2"
            role="group"
            aria-label="Cerrar sesión"
          >
            {/* * Como las demás confirmaciones: el aviso con la pregunta y el detalle, y los botones aparte. */}
            <Alert severity="warning">
              <p className="font-semibold">{signOutWarning?.title}</p>
              <p className="mt-0.5">{signOutWarning?.text}</p>
            </Alert>
            <button
              type="submit"
              className={`${buttonClass} border border-danger text-danger hover:bg-danger hover:text-danger-foreground`}
            >
              Sí, cerrar sesión
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className={`${buttonClass} border border-control hover:bg-surface`}
            >
              Cancelar
            </button>
          </form>
        ) : (
          <form
            method="post"
            action={signOutHref}
            onSubmit={(event) => {
              // * Con consecuencias para otros (la caseta), primero se explica y se confirma.
              if (signOutWarning) {
                event.preventDefault();
                setConfirming(true);
              } else close();
            }}
          >
            <button type="submit" className={`${buttonClass} border border-control hover:bg-surface`}>
              Cerrar sesión
            </button>
          </form>
        )}
      </div>
    </details>
  );
}

/**
 * * Botón de la cuenta de la caseta: quién está de turno y, abajo, la cuenta. Más alto que el de un vecino, porque
 * * es lo que la caseta mira. Sin nadie identificado, o a punto de terminar el turno, se ve como advertencia.
 */
function BoothSummary({
  shift,
  account,
  subtitle,
  ending,
}: {
  shift: BoothShift;
  account: string;
  subtitle: string;
  ending: boolean;
}) {
  const label = !shift.name
    ? `Nadie se identificó en la caseta. Cuenta de ${account}`
    : ending
      ? `De turno: ${shift.name}, hasta las ${shift.endsLabel}. Cuenta de ${account}`
      : `De turno: ${shift.name}. Cuenta de ${account}`;
  const warn = !shift.name || ending;
  return (
    <summary
      aria-label={label}
      data-shift={!shift.name ? "unidentified" : ending ? "ending" : "identified"}
      className={`flex h-11 cursor-pointer list-none items-center gap-2.5 rounded-full border pr-4 pl-3.5 text-left [&::-webkit-details-marker]:hidden ${
        warn
          ? "border-accent-text/60 bg-accent/30"
          : "border-control bg-surface group-open/menu:border-transparent group-open/menu:bg-primary/12 group-open/menu:text-primary hover:border-primary"
      }`}
    >
      {!shift.name ? (
        <WarningTriangleIcon className="h-6 w-6 shrink-0 text-accent-text" />
      ) : ending ? (
        <ClockIcon className="h-6 w-6 shrink-0 text-accent-text" />
      ) : (
        <BadgeIcon className="h-6 w-6 shrink-0 text-primary" />
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="max-w-32 truncate text-sm font-semibold">
          {shift.name ? shift.name.split(" ")[0] : "Sin identificar"}
        </span>
        <span className="max-w-32 truncate text-[0.6875rem] text-muted">
          {shift.name && ending ? `hasta ${shift.endsLabel}` : subtitle}
        </span>
      </span>
    </summary>
  );
}
