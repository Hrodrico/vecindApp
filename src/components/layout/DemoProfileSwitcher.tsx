"use client";

import Link from "next/link";
import { QuestionCircleFillIcon } from "@/components/ui/icons";
import { useRef, useState } from "react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useDismiss } from "@/components/ui/useDismiss";
import { Select } from "@/components/ui/Select";
import type { BoothShift } from "./AccountMenu";
import { buttonClass } from "@/components/ui/button-styles";

type Option = { value: string; label: string };

type Props = {
  units: Option[];
  roles: Option[];
  /** Sin valor si el perfil actual no tiene vivienda (personal del condominio). */
  currentUnitId?: string;
  currentRole: string;
  /** Perfiles sin vivienda: al elegirlos se deshabilita el selector de vivienda. */
  rolesWithoutUnit: string[];
  /** Server Action que recibe `unitId` y `role`. */
  action: (formData: FormData) => Promise<void>;
  /** Mi Perfil: celular, patentes y preferencias. */
  profileHref: string;
  /** Guía de uso del perfil elegido. */
  helpHref: string;
  /** Interruptor de modo oscuro (solo si el condominio define una paleta oscura). */
  themeToggle?: boolean;
  /** Cuenta de la caseta con el conserje de turno encendido: quién está de turno, como en el menú de la cuenta. */
  shift?: BoothShift;
  /** Cierra el turno de la caseta. */
  finishShiftAction?: () => Promise<void>;
};

const selectClass = "h-11 w-full rounded-xl border border-control bg-surface px-3 text-sm";

const shiftLinkClass =
  "mt-1 inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline";

/** Modo demo (sin login): elige con qué vivienda y perfil se navega la app. */
export function DemoProfileSwitcher({
  units,
  roles,
  currentUnitId,
  currentRole,
  rolesWithoutUnit,
  action,
  profileHref,
  helpHref,
  themeToggle = false,
  shift,
  finishShiftAction,
}: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  // * Se cierra con Esc o al tocar fuera, como los demás menús.
  useDismiss(open, details, (byKey) => {
    details.current?.removeAttribute("open");
    if (byKey) details.current?.querySelector("summary")?.focus();
  });
  const [role, setRole] = useState(currentRole);
  const unitLabel = units.find((unit) => unit.value === currentUnitId)?.label;
  const roleLabel = roles.find((option) => option.value === currentRole)?.label;
  // * Al personal se le muestra su perfil en vez de una vivienda.
  // * En la caseta, como en el menú de la cuenta, lo primero es quién está de turno.
  const summaryLabel = shift ? (shift.name?.split(" ")[0] ?? "Sin identificar") : (unitLabel ?? roleLabel);
  const shiftLabel = shift ? (shift.name ? `De turno: ${shift.name}. ` : "Nadie se identificó en la caseta. ") : "";

  return (
    <details ref={details} onToggle={(e) => setOpen(e.currentTarget.open)} className="group/menu relative">
      <summary
        aria-label={`${shiftLabel}Modo demo: ${[unitLabel, roleLabel].filter(Boolean).join(", ")}. Cambiar vivienda o perfil`}
        className="flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-full border border-accent bg-surface pr-3 pl-1 text-sm group-open/menu:border-transparent group-open/menu:bg-primary/12 max-sm:pl-3 [&::-webkit-details-marker]:hidden"
      >
        {/* * En celulares se oculta "Demo" (queda el borde de acento) para que no se corte el nombre del condominio. */}
        <span
          data-demo-chip
          className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground max-sm:hidden"
        >
          Demo
        </span>
        <span className="max-w-32 truncate">{summaryLabel}</span>
      </summary>
      <form
        action={action}
        onSubmit={() => details.current?.removeAttribute("open")}
        className="absolute top-full right-0 z-40 mt-2 w-64 space-y-3 rounded-2xl border border-border bg-background p-4 shadow-lg"
      >
        {shift && (
          <div className="rounded-xl bg-surface p-3 text-sm">
            <p className="font-semibold">{shift.name ?? "Nadie se identificó"}</p>
            <p className="text-muted">
              {shift.name ? shift.endsLabel && `De turno hasta las ${shift.endsLabel}` : shift.unidentifiedText}
            </p>
            {/* * Como en el menú de la cuenta real; va en el formulario del panel, así que usa formAction. */}
            {shift.name ? (
              <>
                <button type="submit" formAction={finishShiftAction} className={shiftLinkClass}>
                  Terminar mi turno
                </button>
                {shift.fingerprintHref && (
                  <Link
                    href={shift.fingerprintHref}
                    onClick={() => details.current?.removeAttribute("open")}
                    className={`${shiftLinkClass} block`}
                  >
                    Registrar mi huella
                  </Link>
                )}
              </>
            ) : (
              <Link
                href={shift.href}
                onClick={() => details.current?.removeAttribute("open")}
                className={shiftLinkClass}
              >
                Identificarme
              </Link>
            )}
          </div>
        )}
        <p className="text-xs text-muted">Simula a un usuario mientras no existe el login.</p>
        <label className="block space-y-1 text-sm font-medium">
          <span>Vivienda</span>
          <Select
            name="unitId"
            defaultValue={currentUnitId ?? units[0]?.value}
            disabled={rolesWithoutUnit.includes(role)}
            className={`${selectClass} disabled:opacity-50`}
          >
            {units.map((unit) => (
              <option key={unit.value} value={unit.value}>
                {unit.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Perfil</span>
          <Select name="role" value={role} onChange={(event) => setRole(event.target.value)} className={selectClass}>
            {roles.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </Select>
        </label>
        <button
          type="submit"
          className="min-h-11 w-full rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none"
        >
          Cambiar
        </button>
        <Link
          href={profileHref}
          onClick={() => details.current?.removeAttribute("open")}
          className={`${buttonClass("secondary", "sm")} w-full`}
        >
          Ver perfil
        </Link>
        <Link
          href={helpHref}
          onClick={() => details.current?.removeAttribute("open")}
          className={`${buttonClass("secondary", "sm")} w-full`}
        >
          <QuestionCircleFillIcon aria-hidden className="h-4 w-4" />
          Ayuda
        </Link>
        {/* * El interruptor no envía el formulario: es type="button". */}
        {themeToggle && (
          <div className="border-t border-border pt-3">
            <ThemeToggle />
          </div>
        )}
      </form>
    </details>
  );
}
