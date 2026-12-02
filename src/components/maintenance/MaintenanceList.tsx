import Link from "next/link";
import { StatusBadge } from "./StatusBadge";
import type { MaintenanceStatusTone } from "./types";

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
};

type Props = { items: MaintenanceListItem[]; emptyText: string };

/** Solicitudes de mantención: urgentes primero; al tocar una se abre su detalle e historial. */
export function MaintenanceList({ items, emptyText }: Props) {
  if (!items.length) return <p className="text-sm text-muted">{emptyText}</p>;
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
          </Link>
        </li>
      ))}
    </ul>
  );
}
