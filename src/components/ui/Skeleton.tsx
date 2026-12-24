import type { ReactNode } from "react";

/**
 * Piezas para armar el esqueleto de carga de cada página (fallback de su `<Suspense>`): imitan la
 * forma del contenido para que, al llegar los datos, la página no salte. Mismo patrón que el
 * esqueleto de los trabajos de noua: lo estático (títulos de la página) se ve de inmediato.
 * * `tone`: sobre el fondo de la página, bloques `surface`; dentro de una tarjeta `surface`, bloques `background`.
 */

type Tone = "surface" | "background";

const tones: Record<Tone, string> = { surface: "bg-surface", background: "bg-background" };

/** En alto contraste el sistema iguala los fondos y los bloques no se verían: usan su gris. */
const forcedColors = "forced-colors:bg-[GrayText] forced-colors:forced-color-adjust-none";

/** Bloque gris. El pulso lo da SkeletonPage. */
export function Skeleton({ className = "", tone = "surface" }: { className?: string; tone?: Tone }) {
  return <div data-skeleton className={`rounded-xl ${tones[tone]} ${forcedColors} ${className}`} />;
}

/**
 * Contenedor del esqueleto: anuncia "Cargando…" una sola vez y oculta los bloques al lector de pantalla.
 * * Un solo pulso para todo (no uno por bloque): laten juntos y es más liviano. Quieto con menos movimiento.
 */
export function SkeletonPage({ children, label = "Cargando…" }: { children: ReactNode; label?: string }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="animate-pulse space-y-6 motion-reduce:animate-none">
        {children}
      </div>
    </div>
  );
}

/** Sección: título y contenido. Con `card`, dentro de una tarjeta (como los formularios). */
export function SkeletonSection({ children, card = false }: { children: ReactNode; card?: boolean }) {
  if (!card) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-40 rounded-lg" />
        {children}
      </div>
    );
  }
  return (
    <div className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
      <Skeleton tone="background" className="h-6 w-40 rounded-lg" />
      {children}
    </div>
  );
}

/** Filas de una lista (reservas, visitas, contactos…). */
export function SkeletonList({ rows = 3, tone = "surface" }: { rows?: number; tone?: Tone }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} tone={tone} className="h-16 rounded-2xl" />
      ))}
    </div>
  );
}

/** Campos de un formulario (etiqueta + campo) y su botón. Pensado para ir dentro de una tarjeta. */
export function SkeletonForm({ fields = 3, tone = "background" }: { fields?: number; tone?: Tone }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton tone={tone} className="h-4 w-28 rounded" />
          <Skeleton tone={tone} className="h-12" />
        </div>
      ))}
      <Skeleton tone={tone} className="h-12 rounded-full sm:w-40" />
    </div>
  );
}

/** Grilla de tarjetas con imagen (muro): 1 columna en celular, 3 en escritorio. */
export function SkeletonGrid({ items = 6 }: { items?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: items }, (_, i) => (
        <div key={i} className="space-y-3 rounded-3xl border border-border p-3">
          <Skeleton className="aspect-video rounded-2xl" />
          <Skeleton className="h-5 w-3/4 rounded" />
          <Skeleton className="h-4 rounded" />
          <Skeleton className="h-4 w-1/2 rounded" />
        </div>
      ))}
    </div>
  );
}
