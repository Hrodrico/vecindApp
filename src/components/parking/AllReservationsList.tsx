"use client";

import { useActionState } from "react";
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

const buttonClass =
  "min-h-11 rounded-full border border-border px-4 text-sm font-semibold disabled:opacity-50 transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none not-disabled:hover:border-accent not-disabled:hover:bg-accent/15";

const noAction = async (state: StaffReservationState) => state;

/**
 * Reservas de todos los vecinos, para que conserjería sepa quién ocupa cada estacionamiento. Con
 * `action`, permite liberar las en curso y cancelar las próximas (con advertencia: se avisa a quien reservó).
 */
export function AllReservationsList({ items, emptyText, emptyHint, action }: Props) {
  const [state, formAction, pending] = useActionState(action ?? noAction, { status: "idle" });

  return (
    <div className="space-y-3">
      <FormMessage state={state} variant="boxed" />

      {items.length === 0 ? (
        <EmptyState size="compact" icon={<ParkingIcon />} title={emptyText} description={emptyHint} />
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
          {items.map((item) => (
            <li key={item.id} data-status={item.status} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {item.spotLabel} · {item.unitLabel}
                  </p>
                  <p className="text-sm">{item.residentName}</p>
                  <p className="text-sm text-muted">{item.rangeLabel}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                    item.status === "ongoing"
                      ? "bg-primary text-primary-foreground"
                      : item.status === "upcoming"
                        ? "border border-border bg-surface"
                        : "text-muted"
                  }`}
                >
                  {statusLabels[item.status]}
                </span>
              </div>

              {action && item.status === "ongoing" && (
                // * Liberar no avisa al residente: la visita pudo irse antes de lo previsto.
                <form action={formAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <button
                    type="submit"
                    disabled={pending}
                    aria-label={`Liberar ${item.spotLabel} de ${item.unitLabel}`}
                    className={buttonClass}
                  >
                    Liberar
                  </button>
                </form>
              )}

              {action && item.status === "upcoming" && (
                <details className="group">
                  <summary
                    aria-label={`Cancelar la reserva del ${item.spotLabel} de ${item.unitLabel}`}
                    className={`${buttonClass} inline-flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden`}
                  >
                    Cancelar…
                  </summary>
                  <form
                    action={formAction}
                    className="mt-3 space-y-3 rounded-2xl border border-accent bg-accent/20 p-3"
                  >
                    <input type="hidden" name="id" value={item.id} />
                    <p className="text-sm">
                      <strong>Esta reserva todavía no empieza.</strong> Cancélala solo si la visita no vendrá o si{" "}
                      {item.residentName} lo pidió: le avisaremos en la app.
                    </p>
                    <label className="block space-y-1 text-sm font-medium">
                      <span>Motivo (opcional, va en el correo de aviso)</span>
                      <textarea
                        name="reason"
                        rows={2}
                        maxLength={300}
                        className="w-full rounded-xl border border-border bg-background p-3 text-base"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={pending}
                      className="min-h-11 w-full rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
                    >
                      Cancelar reserva y avisar
                    </button>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
