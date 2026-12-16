"use client";

import { useState, type ComponentProps } from "react";
import { DowntimeConfirm } from "./DowntimeConfirm";

type ConfirmProps = Omit<ComponentProps<typeof DowntimeConfirm>, "open" | "onOpenChange">;

type Props = {
  /** Las acciones de la mantención programada, ej: encender ahora y cancelarla. */
  actions: (ConfirmProps & { id: string })[];
};

/**
 * Acciones de la mantención programada: mientras se confirma una, las demás se ocultan (su "Cancelar" vuelve atrás y
 * recién ahí se elige otra).
 */
export function DowntimeActions({ actions }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      {actions
        .filter((action) => open === null || open === action.id)
        .map(({ id, ...action }) => (
          <div key={id} className={open === id ? "w-full" : undefined}>
            <DowntimeConfirm {...action} open={open === id} onOpenChange={(next) => setOpen(next ? id : null)} />
          </div>
        ))}
    </div>
  );
}
