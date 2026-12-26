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

const areas = {
  screen: "inset-0",
  // * Bajo el header y al lado de la barra lateral (a cualquiera de los dos lados, abierta o en solo íconos).
  // * En espejo (arriba a la derecha y abajo a la izquierda): el saludo y los títulos van arriba a la izquierda.
  app: "-scale-x-100 inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-[calc(3.5rem+env(safe-area-inset-bottom))] transition-[left,right] duration-200 motion-reduce:transition-none lg:top-16 lg:bottom-0 lg:left-60 lg:in-data-[nav-collapsed=true]:left-18 lg:in-data-[nav-side=right]:right-60 lg:in-data-[nav-side=right]:left-0 lg:in-data-[nav-side=right]:in-data-[nav-collapsed=true]:right-18 lg:in-data-[nav-side=right]:in-data-[nav-collapsed=true]:left-0",
} as const;

type Props = {
  /** "screen": toda la pantalla (el ingreso). "app": solo el contenido, entre el header y los menús, en las otras dos esquinas (el inicio). */
  area?: keyof typeof areas;
};

/**
 * * Hojas suaves en dos esquinas del ingreso y del inicio, en el color principal muy transparente: siguen la
 * * paleta de cada condominio y el modo oscuro. Son solo decoración: detrás del contenido, sin foco ni lectura.
 */
export function LeafDecoration({ area = "screen" }: Props) {
  return (
    <div aria-hidden className={`pointer-events-none fixed -z-10 overflow-hidden print:hidden ${areas[area]}`}>
      <Leaves paths={corners.topLeft} className="absolute top-0 left-0 w-48 sm:w-80" />
      <Leaves paths={corners.bottomRight} className="absolute right-0 bottom-0 w-48 rotate-180 sm:w-80" />
    </div>
  );
}
