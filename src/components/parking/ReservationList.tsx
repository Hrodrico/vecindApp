import { ActionForm } from "@/components/ui/ActionForm";
import { buttonClass } from "@/components/ui/button-styles";
import type { ResultAction } from "@/components/ui/action-result";
import { EmptyState } from "@/components/ui/EmptyState";
import { ParkingIcon } from "@/components/ui/icons";

export type ReservationListItem = {
  id: string;
  spotLabel: string;
  rangeLabel: string;
  /** En curso: el botón la libera desde ahora en vez de cancelarla. */
  ongoing: boolean;
};

type Props = {
  items: ReservationListItem[];
  /** Server Action que recibe el `id` de la reserva. Sin ella la lista es solo de lectura. */
  cancelAction?: ResultAction;
  emptyText: string;
  /** Detalle bajo el título del vacío (qué pasará o qué puede hacer la persona). */
  emptyHint?: string;
};

/** Reservas vigentes de la vivienda, con la opción de cancelarlas o liberarlas. */
export function ReservationList({ items, cancelAction, emptyText, emptyHint }: Props) {
  if (items.length === 0)
    return <EmptyState size="compact" icon={<ParkingIcon />} title={emptyText} description={emptyHint} />;

  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
      {items.map((item) => (
        // * `data-reservation` y tabindex -1: al reservar, el formulario trae aquí la vista y el foco.
        <li
          key={item.id}
          data-reservation={item.id}
          tabIndex={-1}
          className="flex items-center justify-between gap-3 rounded-2xl p-4 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <div className="min-w-0">
            <p className="font-semibold">
              {item.spotLabel}
              {item.ongoing && (
                <span className="ml-2 rounded-full bg-primary px-2 py-0.5 align-middle text-xs font-semibold text-primary-foreground">
                  En curso
                </span>
              )}
            </p>
            <p className="text-sm text-muted">{item.rangeLabel}</p>
          </div>
          {cancelAction && (
            <ActionForm action={cancelAction}>
              <input type="hidden" name="id" value={item.id} />
              <button
                type="submit"
                aria-label={`${item.ongoing ? "Liberar" : "Cancelar"} ${item.spotLabel}, ${item.rangeLabel}`}
                className={buttonClass("secondary", "sm")}
              >
                {item.ongoing ? "Liberar" : "Cancelar"}
              </button>
            </ActionForm>
          )}
        </li>
      ))}
    </ul>
  );
}
