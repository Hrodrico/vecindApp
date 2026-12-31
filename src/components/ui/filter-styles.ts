/** Nombre delante de cada fila de filtros ("Estado", "Dónde", "Casas"); el ancho lo pone cada pantalla. */
export const filterLabelClass = "flex min-h-11 shrink-0 items-center text-sm font-medium text-muted";

/** Opción de un filtro en forma de pastilla: la elegida, rellena con el color principal. */
export const filterChipClass = (active: boolean) =>
  `inline-flex min-h-11 max-w-full shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition ${
    active ? "border-primary bg-primary text-primary-foreground" : "border-control bg-background hover:bg-surface"
  }`;
