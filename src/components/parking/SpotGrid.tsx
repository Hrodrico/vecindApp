import { AccessibleIcon } from "@/components/ui/icons";

export type SpotGridItem = {
  id: string;
  /** Texto corto dentro del recuadro, ej: "1". */
  shortLabel: string;
  label: string;
  accessible?: boolean;
  occupied: boolean;
  /** Detalle bajo el estado, ej: "Hasta 18:00 · Casa 5" o "Próxima: Mañana, 10:00". */
  detail?: string;
};

type Props = {
  items: SpotGridItem[];
};

/** Estado actual de cada estacionamiento: libre u ocupado, con el detalle de su reserva. */
export function SpotGrid({ items }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((item) => (
        <li
          key={item.id}
          data-state={item.occupied ? "occupied" : "free"}
          className={`flex gap-3 rounded-2xl border p-3 ${
            item.occupied ? "border-border bg-surface" : "border-primary/40 bg-background"
          }`}
        >
          <span
            aria-hidden
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${
              item.occupied ? "border border-border bg-background text-muted" : "bg-primary text-primary-foreground"
            }`}
          >
            {item.shortLabel}
          </span>
          <span className="min-w-0 text-sm">
            <span className="sr-only">{item.label}: </span>
            <span className="flex items-center gap-1 font-semibold">
              {item.occupied ? "Ocupado" : "Libre"}
              {item.accessible && (
                <>
                  <AccessibleIcon className="h-4 w-4 text-accent-text" />
                  <span className="sr-only"> (para personas con discapacidad)</span>
                </>
              )}
            </span>
            {item.detail && <span className="block text-muted">{item.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
