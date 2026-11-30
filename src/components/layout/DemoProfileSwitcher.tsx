"use client";

import { useRef } from "react";

type Option = { value: string; label: string };

type Props = {
  units: Option[];
  roles: Option[];
  currentUnitId: string;
  currentRole: string;
  /** Server Action que recibe `unitId` y `role`. */
  action: (formData: FormData) => Promise<void>;
};

const selectClass = "h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm";

/** Modo demo (sin login): elige con qué vivienda y perfil se navega la app. */
export function DemoProfileSwitcher({ units, roles, currentUnitId, currentRole, action }: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const unitLabel = units.find((unit) => unit.value === currentUnitId)?.label;
  const roleLabel = roles.find((role) => role.value === currentRole)?.label;

  return (
    <details ref={details} className="relative">
      <summary
        aria-label={`Modo demo: ${unitLabel}, ${roleLabel}. Cambiar vivienda o perfil`}
        className="flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-full border border-border bg-surface pr-3 pl-1 text-sm [&::-webkit-details-marker]:hidden"
      >
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">Demo</span>
        <span className="max-w-24 truncate">{unitLabel}</span>
      </summary>
      <form
        action={action}
        onSubmit={() => details.current?.removeAttribute("open")}
        className="absolute top-full right-0 z-40 mt-2 w-64 space-y-3 rounded-2xl border border-border bg-background p-4 shadow-lg"
      >
        <p className="text-xs text-muted">Simula a un usuario mientras no existe el login.</p>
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
        <label className="block space-y-1 text-sm font-medium">
          <span>Perfil</span>
          <select name="role" defaultValue={currentRole} className={selectClass}>
            {roles.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="min-h-11 w-full rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-95 motion-reduce:active:scale-100"
        >
          Cambiar
        </button>
      </form>
    </details>
  );
}
