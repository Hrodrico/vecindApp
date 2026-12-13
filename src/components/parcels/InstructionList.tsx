"use client";

import { useState } from "react";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import type { ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import type { InstructionItem } from "./types";

type Props = {
  items: InstructionItem[];
  /** Recibe `id`. */
  refuseAction: ResultAction;
};

/**
 * Lo que los vecinos pidieron para lo que aún no llega: no recibirla o que es importante. Lo ve toda la caseta, en
 * cualquier turno, hasta que llegue: antes quedaba en la memoria de quien atendió.
 */
export function InstructionList({ items, refuseAction }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul aria-labelledby="indicaciones" className="space-y-3">
      {items.map((item) => {
        const panelId = `rechazar-${item.id}`;
        const confirming = open === item.id;
        return (
          <li
            key={item.id}
            className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-background p-4"
          >
            <div className="flex w-full flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 space-y-0.5">
                <p className="text-lg leading-snug font-semibold">{item.unitLabel}</p>
                <p className="font-semibold">{item.personName}</p>
                <p className="text-sm text-muted">{item.detail}</p>
                {item.note && <p className="text-sm">{item.note}</p>}
              </div>
              <span
                className={`rounded-full px-3 py-0.5 text-sm font-semibold ${
                  item.reject ? "bg-danger text-danger-foreground" : "bg-primary text-primary-foreground"
                }`}
              >
                {item.reject ? "No recibir" : "Importante"}
              </span>
            </div>
            {item.reject ? (
              <>
                <button
                  type="button"
                  onClick={() => setOpen(confirming ? null : item.id)}
                  aria-expanded={confirming}
                  aria-controls={panelId}
                  className={buttonClass("secondary", "sm")}
                >
                  La rechacé
                </button>
                <div id={panelId} hidden={!confirming} className="w-full rounded-2xl bg-surface p-4">
                  {confirming && (
                    <ConfirmForm
                      action={refuseAction}
                      fields={{ id: item.id }}
                      title="¿Llegó y no la recibiste?"
                      text={`${item.personName} recibe el aviso y queda en el historial.`}
                      button="Sí, la rechacé"
                    />
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">Cuando llegue, regístrala para que reciba el aviso.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
