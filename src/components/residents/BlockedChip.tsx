type Props = {
  /**
   * `person`: borde y texto en rojo, junto al nombre. `unit`: relleno rojo con el texto del tema encima (como
   * "Arrendada"), para que la vivienda entera se distinga de una persona.
   */
  variant?: "person" | "unit";
  className?: string;
};

/** Marca de bloqueo que solo ve el super administrador (token danger). */
export function BlockedChip({ variant = "person", className = "" }: Props) {
  return variant === "unit" ? (
    <span className={`rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-danger-foreground ${className}`}>
      Bloqueada
    </span>
  ) : (
    <span className={`rounded-full border border-danger px-2 py-0.5 text-xs font-semibold text-danger ${className}`}>
      Bloqueado
    </span>
  );
}
