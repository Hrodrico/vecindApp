"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import type { ModuleToggleItem } from "./ModuleToggleList";
import { ToggleSwitch, ToggleText } from "./ToggleSwitch";

type Props = { item: ModuleToggleItem & { confirmOff: string }; toggleAction: ResultAction };

/**
 * Interruptor encendido que pide confirmar antes de apagarse (ej: la app de códigos, que deja de pedirse a
 * quienes la usan): al tocarlo abre un aviso con lo que pasará y el botón para apagarlo.
 */
export function ConfirmOffRow({ item, toggleAction }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const textRef = useRef<HTMLParagraphElement>(null);

  // * Al abrir, el foco pasa al aviso: el lector de pantalla lo lee antes de llegar al botón.
  useEffect(() => {
    if (open) textRef.current?.focus();
  }, [open]);

  return (
    <div>
      <div className="flex items-center justify-between gap-4 p-4">
        <ToggleText item={item} />
        <ToggleSwitch
          item={item}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        />
      </div>
      {open && (
        <div id={panelId} className="mx-4 mb-4 space-y-3 rounded-2xl border border-border bg-surface p-4">
          <p ref={textRef} tabIndex={-1} className="outline-none">
            {item.confirmOff}
          </p>
          <div className="flex flex-wrap gap-3">
            <ActionForm action={toggleAction}>
              <input type="hidden" name="key" value={item.key} />
              <input type="hidden" name="enabled" value="false" />
              <button
                type="submit"
                className="min-h-11 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
              >
                Apagar
              </button>
            </ActionForm>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-full border border-border px-6 font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
