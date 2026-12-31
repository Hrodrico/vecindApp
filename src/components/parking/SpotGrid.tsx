import { AccessibleIcon } from "@/components/ui/icons";

/** Semáforo: libre (verde), libre con una reserva que empieza pronto (amarillo) u ocupado (rojo). */
export type SpotGridState = "free" | "soon" | "occupied";

export type SpotGridItem = {
  id: string;
  /** Texto corto dentro del recuadro, ej: "1". */
  shortLabel: string;
  label: string;
  accessible?: boolean;
  state: SpotGridState;
  /** Datos bajo el estado, ej: ["Hasta 18:00", "Casa 5", "Ana Pérez"] o ["Próxima: Mañana, 10:00"]. */
  detail?: string[];
};

type Props = {
  items: SpotGridItem[];
};

/**
 * * Cada estado con su color y su texto: el color se lee de un vistazo y el texto dice lo mismo (el color nunca va solo).
 * * La tarjeta lleva un tono suave y el número, el color pleno.
 */
const states = {
  free: { text: "Libre", card: "border-success/40 bg-success/8", badge: "bg-success text-success-foreground" },
  soon: {
    text: "Se ocupa pronto",
    card: "border-warning/60 bg-warning/12",
    badge: "bg-warning text-warning-foreground",
  },
  occupied: { text: "Ocupado", card: "border-danger/40 bg-danger/8", badge: "bg-danger text-danger-foreground" },
} as const satisfies Record<SpotGridState, { text: string; card: string; badge: string }>;

/** Libre y para personas con discapacidad: azul, como se pintan en Chile. Por ocuparse u ocupado, sigue el semáforo. */
const freeAccessible = {
  ...states.free,
  card: "border-accessible/40 bg-accessible/8",
  badge: "bg-accessible text-accessible-foreground",
};

const lookOf = ({ state, accessible }: SpotGridItem) =>
  state === "free" && accessible ? freeAccessible : states[state];

/**
 * Estado actual de cada estacionamiento, en su orden físico y en tarjetas del mismo tamaño, como un semáforo:
 * verde libre (azul el de personas con discapacidad), amarillo libre con una reserva que empieza dentro de una hora y rojo ocupado (con la vivienda y
 * hasta qué hora).
 */
export function SpotGrid({ items }: Props) {
  const count = (state: SpotGridState) => items.filter((item) => item.state === state).length;
  const free = count("free");
  const soon = count("soon");
  const occupied = count("occupied");

  return (
    <div className="space-y-3">
      {/* * Los tres colores del semáforo, en su orden; el amarillo solo si hay alguno (no suma ruido el resto del día). */}
      <p className="text-sm text-muted">
        <strong className="font-semibold text-foreground">{free}</strong> {free === 1 ? "libre" : "libres"} ·{" "}
        {soon > 0 && (
          <>
            <strong className="font-semibold text-foreground">{soon}</strong>{" "}
            {soon === 1 ? "se ocupa pronto" : "se ocupan pronto"} ·{" "}
          </>
        )}
        <strong className="font-semibold text-foreground">{occupied}</strong> {occupied === 1 ? "ocupado" : "ocupados"}
      </p>
      <ul className="grid auto-rows-fr grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
        {items.map((item) => (
          <li
            key={item.id}
            data-state={item.state}
            // * Todas del mismo alto (`auto-rows-fr`): la grilla representa los lugares físicos y se lee en filas parejas.
            // * Es un mínimo, no un alto fijo: con la letra grande del teléfono crecen y no cortan quién ocupa.
            className={`flex min-h-30 min-w-0 flex-col gap-1.5 rounded-2xl border p-2.5 sm:min-h-34 sm:p-3 ${lookOf(item).card}`}
          >
            <span className="flex items-center justify-between gap-2">
              <span
                aria-hidden
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base font-bold sm:h-9 sm:w-9 ${lookOf(item).badge}`}
              >
                {item.shortLabel}
              </span>
              {item.accessible && (
                <AccessibleIcon
                  className={`h-4 w-4 shrink-0 ${item.state === "free" ? "text-accessible" : "text-accent-text"}`}
                />
              )}
            </span>
            <span className="text-sm leading-[1.25rem]">
              <span className="sr-only">{item.label}: </span>
              <span className="font-semibold">{lookOf(item).text}</span>
              {item.accessible && <span className="sr-only"> (para personas con discapacidad)</span>}
            </span>
            {item.detail && item.detail.length > 0 && (
              /**
               * * Dos líneas, cada una cortada con "…": la primera (la hora) sola y el resto juntos. El detalle
               * * completo está en la lista de abajo y lo lee el lector de pantalla (el corte es solo visual).
               */
              <span className="text-xs leading-[1rem] sm:text-sm sm:leading-[1.25rem]">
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
