type Props = {
  /** "Bloqueado" para una persona; "Bloqueada" para una vivienda. */
  label?: string;
  className?: string;
};

/** Marca de bloqueo que solo ve el super administrador: borde y texto en rojo (token danger). */
export function BlockedChip({ label = "Bloqueado", className = "" }: Props) {
  return (
    <span className={`rounded-full border border-danger px-2 py-0.5 text-xs font-semibold text-danger ${className}`}>
      {label}
    </span>
  );
}
