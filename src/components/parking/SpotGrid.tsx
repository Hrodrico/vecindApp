import { AccessibleIcon } from "@/components/ui/icons";

export type SpotGridItem = {
  id: string;
  /** Texto corto dentro del recuadro, ej: "1". */
  shortLabel: string;
  label: string;
  accessible?: boolean;
  occupied: boolean;
  /** Líneas bajo el estado, ej: ["Hasta 18:00", "Casa 5", "Ana Pérez"] o ["Próxima: Mañana, 10:00 – 12:00"]. */
  detail?: string[];
};

type Props = {
  items: SpotGridItem[];
};

/**
 * Estado actual de cada estacionamiento, en su orden físico. Lo que conserjería busca son los ocupados (de qué
 * vivienda y hasta qué hora): van destacados, con el número relleno; los libres, discretos, con el número en borde.
 */
export function SpotGrid({ items }: Props) {
  const occupied = items.filter((item) => item.occupied).length;
  const free = items.length - occupied;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        <strong className="font-semibold text-foreground">{free}</strong> {free === 1 ? "libre" : "libres"} ·{" "}
        <strong className="font-semibold text-foreground">{occupied}</strong> {occupied === 1 ? "ocupado" : "ocupados"}
      </p>
      {/* * `items-start`: un libre no se estira a la altura del ocupado de su fila. */}
      <ul className="grid grid-cols-3 items-start gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
        {items.map((item) => (
          <li
            key={item.id}
            data-state={item.occupied ? "occupied" : "free"}
            className={`min-w-0 space-y-2 rounded-2xl border p-2.5 sm:p-3 ${
              item.occupied ? "border-primary/50 bg-primary/12" : "border-border bg-background"
            }`}
          >
            {/* * Si el estado no cabe junto al número (celular), baja a la línea siguiente. */}
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                aria-hidden
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-bold ${
                  item.occupied ? "bg-primary text-primary-foreground" : "border border-primary/40 text-primary"
                }`}
              >
                {item.shortLabel}
              </span>
              <span className="sr-only">{item.label}: </span>
              <span className={`text-sm ${item.occupied ? "font-semibold" : "text-muted"}`}>
                {item.occupied ? "Ocupado" : "Libre"}
              </span>
              {item.accessible && (
                <>
                  <AccessibleIcon className="h-4 w-4 shrink-0 text-accent-text" />
                  <span className="sr-only"> (para personas con discapacidad)</span>
                </>
              )}
            </span>
            {item.detail && item.detail.length > 0 && (
              <span className={`block text-xs sm:text-sm ${item.occupied ? "" : "text-muted"}`}>
                {item.detail.map((line, index) => (
                  // * Entre líneas, el lector de pantalla hace una pausa (la coma no se ve).
                  <span key={`${index}-${line}`} className="block break-words">
                    {index > 0 && <span className="sr-only">, </span>}
                    {line}
                  </span>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
