/**
 * * Casa exterior (da a la calle, no al pasaje del condominio): la misma marca en la vivienda, el listado de
 * * Vecinos y el censo de mascotas, donde dice si la mascota anda dentro del condominio o en la calle.
 */
export function ExteriorChip({ size = "sm" }: { size?: "xs" | "sm" }) {
  return (
    <span
      className={`shrink-0 rounded-full border border-border font-semibold ${
        size === "xs" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      }`}
    >
      Exterior
    </span>
  );
}
