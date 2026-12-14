import type { ReactNode } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { ChevronDownIcon } from "@/components/ui/icons";
import { ConfirmOffRow } from "./ConfirmOffRow";
import { ToggleSwitch, ToggleText } from "./ToggleSwitch";
import { buttonClass } from "@/components/ui/button-styles";

export type ModuleToggleItem = {
  key: string;
  label: string;
  /** Nombre técnico, más chico bajo el nombre (ej: "Passkey"). */
  subtitle?: string;
  /** Ícono en un círculo junto al nombre (ej: la huella), como en Mi Perfil. */
  icon?: ReactNode;
  /** Una frase corta: qué es. */
  description: string;
  /** El resto de la explicación (qué pasa al apagarla, quién la ve), en el signo de pregunta. */
  help?: string;
  enabled: boolean;
  /** Si es una sección de un módulo: nombre del módulo, para explicar por qué está bloqueada. */
  parentLabel?: string;
  /** El módulo padre está apagado: la sección queda apagada y no se puede encender. */
  locked?: boolean;
  /** Algo más que se configura con la sección (ej: el correo del comité bajo "Copia al comité"). */
  children?: ReactNode;
  /** Encendido, pide confirmar antes de apagarlo con este aviso (ej: cuántas personas lo usan). */
  confirmOff?: string;
  /** Botón de esa confirmación; por defecto, "Apagar". */
  confirmOffLabel?: string;
  /** Cómo se lee el estado si no es "Encendido" o "Apagado" (ej: "Responsable"). */
  stateText?: string;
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
                className={`${buttonClass("secondary", "sm")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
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
  const { confirmOff } = item;
  if (item.enabled && confirmOff) return <ConfirmOffRow item={{ ...item, confirmOff }} toggleAction={toggleAction} />;
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <ToggleText item={item} />
      <ActionForm action={toggleAction}>
        <input type="hidden" name="key" value={item.key} />
        <input type="hidden" name="enabled" value={String(!item.enabled)} />
        {/* * Interruptor: un botón que envía el estado contrario, así funciona sin JavaScript. */}
        <ToggleSwitch item={item} />
      </ActionForm>
    </div>
  );
}
