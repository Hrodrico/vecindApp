import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";

export type ModuleToggleItem = {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  /** Si es una sección de un módulo: nombre del módulo, para mostrarla anidada. */
  parentLabel?: string;
  /** El módulo padre está apagado: la sección queda apagada y no se puede encender. */
  locked?: boolean;
};

type Props = {
  items: ModuleToggleItem[];
  /** Server Action que recibe `key` y `enabled` ("true" o "false": el estado al que se cambia). */
  toggleAction: ResultAction;
};

/** Interruptores para encender o apagar los módulos de la app y sus secciones. */
export function ModuleToggleList({ items, toggleAction }: Props) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
      {items.map((item) => {
        const nested = Boolean(item.parentLabel);
        return (
          <li
            key={item.key}
            data-nested={nested || undefined}
            className={`flex items-center justify-between gap-4 p-4 ${nested ? "pl-8" : ""}`}
          >
            <div className={`min-w-0 ${nested ? "border-l-2 border-border pl-3" : ""}`}>
              <p id={`modulo-${item.key}`} className="font-semibold">
                {item.label}
              </p>
              <p className="text-sm text-muted">{item.description}</p>
              <p className="text-sm font-medium" data-state={item.enabled ? "on" : "off"}>
                {item.locked
                  ? `Apagada porque ${item.parentLabel} está apagado`
                  : item.enabled
                    ? "Encendido"
                    : "Apagado"}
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
          </li>
        );
      })}
    </ul>
  );
}
