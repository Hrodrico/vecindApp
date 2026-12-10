import { StatusBadge } from "./StatusBadge";
import type { MaintenanceStatusTone } from "./types";

export type MaintenanceHistoryItem = {
  id: string;
  status: MaintenanceStatusTone;
  statusLabel: string;
  note?: string;
  /** Ej: "Carla Pérez · Hoy, 10:15". */
  byLine: string;
};

/** Qué decir mientras no hay cambios registrados, según el estado actual (una cerrada no "se revisará pronto"). */
const emptyText: Record<MaintenanceStatusTone, string | null> = {
  open: "Aún sin novedades: la gestión la revisará pronto.",
  in_progress: "La gestión está trabajando en esto.",
  resolved: null,
  discarded: null,
};

type Props = {
  items: MaintenanceHistoryItem[];
  /** Estado actual de la solicitud: decide el texto cuando aún no hay historial. */
  status: MaintenanceStatusTone;
};

/** Avance de una solicitud: cada cambio de estado con su nota, del más antiguo al más reciente. */
export function MaintenanceHistory({ items, status }: Props) {
  if (!items.length) {
    const text = emptyText[status];
    return text ? <p className="text-sm text-muted">{text}</p> : null;
  }
  return (
    <ol aria-label="Historial" className="space-y-3 border-l-2 border-border pl-4">
      {items.map((item) => (
        <li key={item.id} className="space-y-1">
          <StatusBadge tone={item.status} label={item.statusLabel} />
          {item.note && <p className="text-sm">{item.note}</p>}
          <p className="text-xs text-muted">{item.byLine}</p>
        </li>
      ))}
    </ol>
  );
}
