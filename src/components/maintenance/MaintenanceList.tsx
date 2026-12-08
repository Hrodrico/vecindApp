import Link from "next/link";
import { StatusBadge } from "./StatusBadge";
import type { MaintenanceStatusTone } from "./types";
import { EmptyState } from "@/components/ui/EmptyState";
import { WrenchIcon } from "@/components/ui/icons";

export type MaintenanceListItem = {
  id: string;
  href: string;
  title: string;
  categoryLabel: string;
  status: MaintenanceStatusTone;
  statusLabel: string;
  urgent: boolean;
  /** "Espacio común" o la vivienda (ej: "Casa 7"). */
  placeLabel: string;
  /** Ej: "Hoy, 10:15". */
  createdLabel: string;
  photoCount: number;
  /** Pasó su plazo (según la prioridad) y sigue pendiente. */
  overdue: boolean;
  /** Ej: "Plazo: Mañana, 09:00" o "Vencida desde lun 1 dic, 09:00". Solo las pendientes. */
  dueLabel?: string;
  /** Ej: "A 3 vecinos más les pasa". */
  supportLabel?: string;
};

type Props = {
  items: MaintenanceListItem[];
  emptyText: string;
  /** Detalle bajo el título del vacío (qué pasará o qué puede hacer la persona). */
  emptyHint?: string;
};

/** Solicitudes de mantención: urgentes primero; al tocar una se abre su detalle e historial. */
export function MaintenanceList({ items, emptyText, emptyHint }: Props) {
  if (!items.length)
    return <EmptyState size="compact" icon={<WrenchIcon />} title={emptyText} description={emptyHint} />;
  return (
    <ul aria-label="Solicitudes" className="space-y-3">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={item.href}
            className="block space-y-2 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
          >
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={item.status} label={item.statusLabel} />
              {item.urgent && (
                <span className="rounded-full border border-danger px-2 py-0.5 text-xs font-semibold text-danger">
                  Urgente
                </span>
              )}
              <span className="text-xs text-muted">{item.categoryLabel}</span>
            </span>
            <span className="block font-semibold">{item.title}</span>
            <span className="block text-sm text-muted">
              {item.placeLabel} · {item.createdLabel}
              {item.photoCount > 0 && ` · ${item.photoCount === 1 ? "1 foto" : `${item.photoCount} fotos`}`}
            </span>
            {(item.dueLabel || item.supportLabel) && (
              <span className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {item.dueLabel && (
                  <span className={item.overdue ? "font-semibold text-danger" : "text-muted"}>{item.dueLabel}</span>
                )}
                {item.supportLabel && <span className="text-muted">{item.supportLabel}</span>}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
