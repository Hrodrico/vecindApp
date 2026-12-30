"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { buttonClass } from "@/components/ui/button-styles";
import { ConfirmForm } from "./ConfirmForm";
import type { ResidentAction } from "./types";

type Props = {
  unitId: string;
  unitLabel: string;
  rented: boolean;
  /** Vive un arrendatario: la marca no se quita. */
  hasTenant: boolean;
  /** Vehículos y mascotas de la casa, ej: "1 vehículo y 2 mascotas"; vacío si no hay. */
  things: string;
  /** Familia registrada además del dueño y su cónyuge: se da de baja al arrendarla. */
  family: string[];
  /** Recibe `unitId` y `rented`. */
  action: ResidentAction;
};

/** Arriendo de la vivienda: se marca apenas el dueño la deja, aunque el arrendatario llegue meses después. */
export function RentalStatus({ unitId, unitLabel, rented, hasTenant, things, family, action }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  // * Con el cambio hecho, la confirmación se cierra.
  const [seen, setSeen] = useState(rented);
  if (seen !== rented) {
    setSeen(rented);
    setOpen(false);
  }
  // * El foco pasa a la confirmación y, al cancelar, vuelve al botón que la abrió.
  function toggle(next: boolean) {
    flushSync(() => setOpen(next));
    (next ? panel : opener).current?.focus();
  }
  const leaving = [
    ...(things ? [`Salen de la casa ${things}.`] : []),
    "Se dan de baja las visitas frecuentes y autorizadas que pidió.",
    ...(family.length
      ? [`También se ${family.length === 1 ? "da" : "dan"} de baja ${new Intl.ListFormat("es").format(family)}.`]
      : []),
    "Si se cambia a otra casa del condominio, usa antes “Cambiar de vivienda”.",
  ];
  const status = hasTenant
    ? "vive un arrendatario."
    : rented
      ? "sin arrendatario por ahora. El dueño no vive aquí."
      : "vive el dueño o está desocupada.";
  return (
    <div className="space-y-4 rounded-2xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <span className="font-semibold">{rented ? "Arrendada" : "Sin arrendar"}:</span> {status}
        </p>
        {!hasTenant && (
          <button
            ref={opener}
            type="button"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            onClick={() => toggle(!open)}
            className={`${buttonClass("secondary", "sm")} w-full sm:w-auto`}
          >
            {rented ? "Ya no se arrienda" : "Marcar como arrendada"}
          </button>
        )}
      </div>
      {open && !hasTenant && (
        <div
          ref={panel}
          id={panelId}
          role="group"
          aria-label="Confirmar el cambio"
          tabIndex={-1}
          className="outline-none"
        >
          <ConfirmForm
            action={action}
            fields={{ unitId, rented: String(!rented) }}
            title={rented ? `¿${unitLabel} ya no se arrienda?` : `¿Marcar ${unitLabel} como arrendada?`}
            text={
              rented
                ? "Úsalo si el dueño volvió a vivir aquí o la vendió."
                : "El dueño sigue registrado, pero deja de vivir aquí."
            }
            list={
              rented
                ? [
                    "Agrega a quienes llegan con él, o reactívalos en “Dados de baja” si ya estaban.",
                    "Los vehículos y las mascotas se registran de nuevo.",
                  ]
                : leaving
            }
            button={rented ? "Sí, ya no se arrienda" : "Sí, marcar como arrendada"}
            severity={rented ? "info" : "warning"}
            onCancel={() => toggle(false)}
          />
        </div>
      )}
    </div>
  );
}
