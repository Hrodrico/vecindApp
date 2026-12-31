import type { ButtonHTMLAttributes } from "react";
import { HelpTip } from "@/components/ui/HelpTip";
import type { ModuleToggleItem } from "./ModuleToggleList";

/** Nombre, descripción y estado de un interruptor; el nombre es el nombre accesible del interruptor. */
export function ToggleText({ item }: { item: ModuleToggleItem }) {
  // * El signo de pregunta va fuera del nombre: si no, sería parte del nombre accesible del interruptor.
  const name = (
    <div className="flex items-center">
      <p id={`modulo-${item.key}`} className="leading-tight font-semibold">
        {item.label}
      </p>
      {item.help && <HelpTip about={item.label} text={item.help} />}
    </div>
  );
  return (
    <div className="min-w-0">
      {item.icon || item.subtitle ? (
        // * Título y subtítulo con su ícono, igual que en Mi Perfil (Seguridad del ingreso).
        <div className="mb-1 flex items-center gap-3">
          {item.icon && (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
              {item.icon}
            </span>
          )}
          <div className="min-w-0">
            {name}
            {item.subtitle && <p className="text-xs text-muted">{item.subtitle}</p>}
          </div>
        </div>
      ) : (
        name
      )}
      <p className="text-sm text-muted">{item.description}</p>
      <p className="text-sm font-medium" data-state={item.enabled ? "on" : "off"}>
        {item.locked
          ? `Apagada porque ${item.parentLabel} está apagado`
          : (item.stateText ?? (item.enabled ? "Encendido" : "Apagado"))}
      </p>
    </div>
  );
}

type SwitchProps = { item: ModuleToggleItem } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "role" | "className">;

export function ToggleSwitch({ item, type = "submit", ...props }: SwitchProps) {
  return (
    <button
      {...props}
      type={type}
      role="switch"
      aria-checked={item.enabled}
      aria-labelledby={`modulo-${item.key}`}
      disabled={item.locked}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:active:scale-100 ${
        item.enabled ? "border-primary bg-primary" : "border-control bg-surface"
      }`}
    >
      <span
        aria-hidden
        className={`h-6 w-6 rounded-full shadow transition-transform motion-reduce:transition-none forced-colors:bg-[CanvasText] ${
          item.enabled ? "translate-x-7 bg-primary-foreground" : "translate-x-1 bg-muted"
        }`}
      />
    </button>
  );
}
