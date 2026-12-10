import { AccessibleIcon } from "@/components/ui/icons";

export type SpotGridItem = {
  id: string;
  /** Texto corto dentro del recuadro, ej: "1". */
  shortLabel: string;
  label: string;
  accessible?: boolean;
  occupied: boolean;
  /** Datos bajo el estado, ej: ["Hasta 18:00", "Casa 5", "Ana Pérez"] o ["Próxima: Mañana, 10:00"]. */
  detail?: string[];
};

type Props = {
  items: SpotGridItem[];
};

/**
 * Estado actual de cada estacionamiento, en su orden físico y en tarjetas del mismo tamaño. Lo que conserjería busca
 * son los ocupados (de qué vivienda y hasta qué hora): van destacados por color, con el número relleno; los libres,
 * discretos, con el número en borde.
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
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
        {items.map((item) => (
          <li
            key={item.id}
            data-state={item.occupied ? "occupied" : "free"}
            // * Alto fijo: la grilla representa los lugares físicos y debe leerse en filas parejas.
            className={`flex h-30 min-w-0 flex-col gap-1.5 overflow-hidden rounded-2xl border p-2.5 sm:h-34 sm:p-3 ${
              item.occupied ? "border-primary/50 bg-primary/12" : "border-border bg-background"
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span
                aria-hidden
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base font-bold sm:h-9 sm:w-9 ${
                  item.occupied ? "bg-primary text-primary-foreground" : "border border-primary/40 text-primary"
                }`}
              >
                {item.shortLabel}
              </span>
              {item.accessible && <AccessibleIcon className="h-4 w-4 shrink-0 text-accent-text" />}
            </span>
            <span className="text-sm leading-5">
              <span className="sr-only">{item.label}: </span>
              <span className={item.occupied ? "font-semibold" : "text-muted"}>
                {item.occupied ? "Ocupado" : "Libre"}
              </span>
              {item.accessible && <span className="sr-only"> (para personas con discapacidad)</span>}
            </span>
            {item.detail && item.detail.length > 0 && (
              /**
               * * Dos líneas, cada una cortada con "…": la primera (la hora) sola y el resto juntos. El detalle
               * * completo está en la lista de abajo y lo lee el lector de pantalla (el corte es solo visual).
               */
              <span className={`text-xs leading-4 sm:text-sm sm:leading-5 ${item.occupied ? "" : "text-muted"}`}>
                <span className="sr-only">, </span>
                <span className="block truncate">{item.detail[0]}</span>
                {item.detail.length > 1 && (
                  <span className="block truncate">
                    <span className="sr-only">, </span>
                    {item.detail.slice(1).join(" · ")}
                  </span>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
