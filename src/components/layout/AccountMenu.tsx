"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useDismiss } from "@/components/ui/useDismiss";

type Option = { value: string; label: string };

type Props = {
  name: string;
  /** Lo que se muestra bajo el nombre: la vivienda actual o el perfil (personal sin vivienda). */
  subtitle: string;
  /** Viviendas de la persona. Con más de una, puede elegir con cuál usar la app. */
  units: Option[];
  currentUnitId?: string;
  /** Server Action que recibe `unitId`. */
  unitAction: (formData: FormData) => Promise<void>;
  signOutAction: () => Promise<void>;
  /** Mi Perfil: celular, patentes y preferencias. */
  profileHref: string;
  /** Interruptor de modo oscuro (solo si el condominio define una paleta oscura). */
  themeToggle?: boolean;
};

const selectClass = "h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm";
const buttonClass =
  "min-h-11 w-full rounded-full px-4 text-sm font-semibold transition active:scale-95 motion-reduce:active:scale-100";

/** Menú de la cuenta en el header: quién soy, Mi Perfil, con qué vivienda uso la app, modo oscuro y cerrar sesión. */
export function AccountMenu({
  name,
  subtitle,
  units,
  currentUnitId,
  unitAction,
  signOutAction,
  profileHref,
  themeToggle = false,
}: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  // * Se cierra con Esc o al tocar fuera, como los demás menús.
  useDismiss(open, details, (byKey) => {
    details.current?.removeAttribute("open");
    if (byKey) details.current?.querySelector("summary")?.focus();
  });
  const close = () => details.current?.removeAttribute("open");
  const firstName = name.split(" ")[0];

  return (
    <details ref={details} onToggle={(e) => setOpen(e.currentTarget.open)} className="relative">
      <summary
        aria-label={`Cuenta de ${name}, ${subtitle}`}
        className="flex h-9 cursor-pointer list-none items-center rounded-full border border-border bg-surface px-3 text-sm [&::-webkit-details-marker]:hidden"
      >
        <span className="max-w-24 truncate">{firstName}</span>
      </summary>
      <div className="absolute top-full right-0 z-40 mt-2 w-64 space-y-3 rounded-2xl border border-border bg-background p-4 shadow-lg">
        <div>
          <p className="font-semibold">{name}</p>
          <p className="text-sm text-muted">{subtitle}</p>
        </div>
        <Link
          href={profileHref}
          onClick={close}
          className={`${buttonClass} flex items-center justify-center border border-border hover:bg-surface`}
        >
          Mi perfil
        </Link>
        {units.length > 1 && (
          <form action={unitAction} onSubmit={close} className="space-y-2">
            <label className="block space-y-1 text-sm font-medium">
              <span>Vivienda</span>
              <select name="unitId" defaultValue={currentUnitId} className={selectClass}>
                {units.map((unit) => (
                  <option key={unit.value} value={unit.value}>
                    {unit.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={`${buttonClass} bg-primary text-primary-foreground`}>
              Cambiar de vivienda
            </button>
          </form>
        )}
        {themeToggle && <ThemeToggle />}
        <form action={signOutAction} onSubmit={close}>
          <button type="submit" className={`${buttonClass} border border-border hover:bg-surface`}>
            Cerrar sesión
          </button>
        </form>
      </div>
    </details>
  );
}
