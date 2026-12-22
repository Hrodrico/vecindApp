/**
 * * Dos hojas anchas que salen de una esquina, separadas por una franja del fondo, como el diseño del ingreso.
 * * La de arriba a la izquierda se apoya en el borde superior; la de abajo a la derecha, en el borde derecho.
 */
const corners = {
  topLeft: ["M0 0 L280 0 C 200 90 90 130 0 300 Z", "M0 330 C 80 190 220 100 400 85 C 320 175 170 215 0 330 Z"],
  bottomRight: ["M0 0 L0 280 C 90 200 130 90 300 0 Z", "M330 0 C 190 80 100 220 85 400 C 175 320 215 170 330 0 Z"],
} as const;

function Leaves({ paths, className }: { paths: readonly [string, string]; className: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className}>
      <path d={paths[0]} className="fill-primary/15" />
      <path d={paths[1]} className="fill-primary/10" />
    </svg>
  );
}

/**
 * * Hojas suaves en dos esquinas de las pantallas de ingreso, en el color principal muy transparente: siguen la
 * * paleta de cada condominio y el modo oscuro. Son solo decoración: detrás del contenido, sin foco ni lectura.
 */
export function LeafDecoration() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <Leaves paths={corners.topLeft} className="absolute top-0 left-0 w-48 sm:w-80" />
      <Leaves paths={corners.bottomRight} className="absolute right-0 bottom-0 w-48 rotate-180 sm:w-80" />
    </div>
  );
}
