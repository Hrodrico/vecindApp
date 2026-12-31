"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { FormMessage } from "@/components/ui/FormMessage";
import type { ActionResult } from "@/components/ui/action-result";
import { EmptyState } from "@/components/ui/EmptyState";
import { ParkingIcon } from "@/components/ui/icons";

export type ReservationStatus = "ongoing" | "upcoming" | "finished";

export type AllReservationsItem = {
  id: string;
  spotLabel: string;
  unitLabel: string;
  residentName: string;
  rangeLabel: string;
  status: ReservationStatus;
};

/** Resultado de liberar o cancelar una reserva (ver `ActionResult`). */
export type StaffReservationState = ActionResult;

type Props = {
  items: AllReservationsItem[];
  emptyText: string;
  /** Detalle bajo el título del vacío (qué pasará o qué puede hacer la persona). */
  emptyHint?: string;
  /**
   * Server Action del personal que recibe `id` (y `reason` al cancelar una futura). Sin ella, la
   * lista es solo de lectura.
   */
  action?: (state: StaffReservationState, formData: FormData) => Promise<StaffReservationState>;
};

const statusLabels: Record<ReservationStatus, string> = {
  ongoing: "En curso",
  upcoming: "Próxima",
  finished: "Terminada",
};

const noAction = async (state: StaffReservationState) => state;

/**
 * Reservas de todos los vecinos, para que conserjería sepa quién ocupa cada estacionamiento. Con
 * `action`, permite liberar las en curso y cancelar las próximas (con advertencia: se avisa a quien reservó).
 */
export function AllReservationsList({ items, emptyText, emptyHint, action }: Props) {
  const [state, formAction, pending] = useActionState(action ?? noAction, { status: "idle" });
  // * La reserva cuya cancelación se está confirmando (una a la vez).
  const [confirming, setConfirming] = useState<string>();

  return (
    <div className="space-y-3">
      <FormMessage state={state} variant="boxed" />

      {items.length === 0 ? (
        <EmptyState size="compact" icon={<ParkingIcon />} title={emptyText} description={emptyHint} />
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
          {items.map((item) => (
            <li
              key={item.id}
              data-status={item.status}
              // * En computador, el estado y el botón van a la derecha; en celular, el botón bajo los datos.
              className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-3 p-4"
            >
              <div className="min-w-0 sm:row-span-2">
                <p className="font-semibold">
                  {item.spotLabel} · {item.unitLabel}
                </p>
                <p className="text-sm">{item.residentName}</p>
                <p className="text-sm text-muted">{item.rangeLabel}</p>
              </div>
              <span
                className={`self-start justify-self-end rounded-full px-2 py-0.5 text-xs font-semibold ${
                  item.status === "ongoing"
                    ? "bg-primary text-primary-foreground"
                    : item.status === "upcoming"
                      ? "border border-border bg-surface"
                      : "text-muted"
                }`}
              >
                {statusLabels[item.status]}
              </span>

              {action && item.status === "ongoing" && (
                // * Liberar no avisa al residente: la visita pudo irse antes de lo previsto.
                <form action={formAction} className="col-span-2 sm:col-span-1 sm:col-start-2 sm:justify-self-end">
                  <input type="hidden" name="id" value={item.id} />
                  <button
                    type="submit"
                    disabled={pending}
                    aria-label={`Liberar ${item.spotLabel} de ${item.unitLabel}`}
                    className={buttonClass("secondary", "sm")}
                  >
                    Liberar
                  </button>
                </form>
              )}

              {action && item.status === "upcoming" && confirming !== item.id && (
                <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:justify-self-end">
                  <button
                    type="button"
                    aria-label={`Cancelar la reserva del ${item.spotLabel} de ${item.unitLabel}`}
                    onClick={() => setConfirming(item.id)}
                    className={buttonClass("secondary", "sm")}
                  >
                    Cancelar reserva
                  </button>
                </div>
              )}

              {action && item.status === "upcoming" && confirming === item.id && (
                // * Como las demás confirmaciones: el aviso con la pregunta y los botones aparte, en un panel neutro.
                <form action={formAction} className="col-span-2 space-y-3 rounded-2xl bg-surface p-3">
                  <input type="hidden" name="id" value={item.id} />
                  <Alert severity="warning">
                    <p className="font-semibold">
                      ¿Cancelar la reserva del {item.spotLabel} de {item.unitLabel}?
                    </p>
                    <p className="mt-0.5">
                      Todavía no empieza. Cancélala solo si la visita no vendrá o si {item.residentName} lo pidió: le
                      avisaremos en la app.
                    </p>
                  </Alert>
                  <label className="block space-y-1 text-sm font-medium">
                    <span>Motivo (opcional, va en el correo de aviso)</span>
                    <textarea
                      name="reason"
                      rows={2}
                      maxLength={300}
                      className="w-full rounded-xl border border-control bg-background p-3 text-base"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={pending} className={buttonClass("danger", "sm")}>
                      Cancelar reserva y avisar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(undefined)}
                      className={buttonClass("secondary", "sm")}
                    >
                      Mantener reserva
                    </button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
