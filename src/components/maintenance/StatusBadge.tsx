import type { MaintenanceStatusTone } from "./types";

const tones: Record<MaintenanceStatusTone, string> = {
  open: "border-warning bg-warning text-warning-foreground",
  in_progress: "border-primary bg-primary text-primary-foreground",
  resolved: "border-border bg-surface text-foreground",
  discarded: "border-border bg-background text-muted",
};

/** Chip del estado de una solicitud (Abierta, En progreso, Resuelta, Descartada). */
export function StatusBadge({ tone, label }: { tone: MaintenanceStatusTone; label: string }) {
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{label}</span>;
}
