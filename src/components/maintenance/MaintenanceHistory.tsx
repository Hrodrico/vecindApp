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

/** Avance de una solicitud: cada cambio de estado con su nota, del más antiguo al más reciente. */
export function MaintenanceHistory({ items }: { items: MaintenanceHistoryItem[] }) {
  if (!items.length) return <p className="text-sm text-muted">Aún sin novedades: la gestión la revisará pronto.</p>;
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
