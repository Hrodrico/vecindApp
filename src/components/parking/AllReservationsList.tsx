export type ReservationStatus = "ongoing" | "upcoming" | "finished";

export type AllReservationsItem = {
  id: string;
  spotLabel: string;
  unitLabel: string;
  residentName: string;
  rangeLabel: string;
  status: ReservationStatus;
};

type Props = {
  items: AllReservationsItem[];
  emptyText: string;
};

const statusLabels: Record<ReservationStatus, string> = {
  ongoing: "En curso",
  upcoming: "Próxima",
  finished: "Terminada",
};

/** Reservas de todos los vecinos, para que conserjería sepa quién ocupa cada estacionamiento. */
export function AllReservationsList({ items, emptyText }: Props) {
  if (items.length === 0) return <p className="text-sm text-muted">{emptyText}</p>;

  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
      {items.map((item) => (
        <li key={item.id} data-status={item.status} className="flex items-start justify-between gap-3 p-4">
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
        </li>
      ))}
    </ul>
  );
}
