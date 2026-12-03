import type { ReactNode } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { ChevronDownIcon } from "@/components/ui/icons";

export type ModuleToggleItem = {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  /** Si es una sección de un módulo: nombre del módulo, para explicar por qué está bloqueada. */
  parentLabel?: string;
  /** El módulo padre está apagado: la sección queda apagada y no se puede encender. */
  locked?: boolean;
  /** Algo más que se configura con la sección (ej: el correo del comité bajo "Copia al comité"). */
  children?: ReactNode;
};

/** Módulo con sus secciones, que se agrupan en un desplegable. */
export type ModuleToggleGroup = ModuleToggleItem & {
  sections?: ModuleToggleItem[];
  /** Parte abierto, ej: si una sección tiene algo pendiente. */
  open?: boolean;
};

type Props = {
  items: ModuleToggleGroup[];
  /** Server Action que recibe `key` y `enabled` ("true" o "false": el estado al que se cambia). */
  toggleAction: ResultAction;
};

/**
 * Interruptores para encender o apagar los módulos de la app. Las secciones de cada módulo van en un
 * desplegable (`<details>`, funciona sin JavaScript) que parte cerrado, salvo que tenga algo pendiente.
 */
export function ModuleToggleList({ items, toggleAction }: Props) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
      {items.map((item) => (
        <li key={item.key}>
          <ToggleRow item={item} toggleAction={toggleAction} />
          {item.sections && item.sections.length > 0 && (
            <details open={item.open} className="group/sections px-4 pb-4">
              <summary
                aria-label={`Secciones de ${item.label} (${item.sections.length})`}
                className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold transition hover:border-primary [&::-webkit-details-marker]:hidden"
              >
                Secciones ({item.sections.length})
                <ChevronDownIcon
                  aria-hidden
                  className="h-4 w-4 transition-transform group-open/sections:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <ul className="mt-3 divide-y divide-border rounded-2xl border border-border">
                {item.sections.map((section) => (
                  <li key={section.key} data-nested>
                    <ToggleRow item={section} toggleAction={toggleAction} />
                    {section.children && <div className="px-4 pb-4">{section.children}</div>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

function ToggleRow({ item, toggleAction }: { item: ModuleToggleItem; toggleAction: ResultAction }) {
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <p id={`modulo-${item.key}`} className="font-semibold">
          {item.label}
        </p>
        <p className="text-sm text-muted">{item.description}</p>
        <p className="text-sm font-medium" data-state={item.enabled ? "on" : "off"}>
          {item.locked ? `Apagada porque ${item.parentLabel} está apagado` : item.enabled ? "Encendido" : "Apagado"}
        </p>
      </div>
      <ActionForm action={toggleAction}>
        <input type="hidden" name="key" value={item.key} />
        <input type="hidden" name="enabled" value={String(!item.enabled)} />
        {/* * Interruptor: un botón que envía el estado contrario, así funciona sin JavaScript. */}
        <button
          type="submit"
          role="switch"
          aria-checked={item.enabled}
          aria-labelledby={`modulo-${item.key}`}
          disabled={item.locked}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:active:scale-100 ${
            item.enabled ? "border-primary bg-primary" : "border-border bg-surface"
          }`}
        >
          <span
            aria-hidden
            className={`h-6 w-6 rounded-full shadow transition-transform motion-reduce:transition-none ${
              item.enabled ? "translate-x-7 bg-primary-foreground" : "translate-x-1 bg-muted"
            }`}
          />
        </button>
      </ActionForm>
    </div>
  );
}
