import type { ReactNode } from "react";

type Props = {
  /** Ícono del tema (ej: `<WallIcon />`); se le da el tamaño aquí. */
  icon: ReactNode;
  title: string;
  /** Qué pasará o qué puede hacer la persona (ej: "Cuando el comité publique, aparecerá aquí."). */
  description?: ReactNode;
  /** Botón o enlace para salir del vacío (ej: "Agregar visita frecuente"). */
  action?: ReactNode;
  /** `compact`: dentro de una tarjeta o bajo un filtro; por defecto, el contenido principal de la página. */
  size?: "default" | "compact";
  className?: string;
};

/**
 * Lo que se ve cuando una lista no tiene registros, igual en toda la app: ícono en un círculo suave, título y
 * detalle centrados, y una acción si la hay. Explica qué falta y qué pasará, en vez de una línea suelta.
 */
export function EmptyState({ icon, title, description, action, size = "default", className = "" }: Props) {
  const compact = size === "compact";
  return (
    <div
      data-empty-state
      className={`flex flex-col items-center rounded-2xl border border-dashed border-border text-center ${
        compact ? "gap-2 px-4 py-6" : "gap-3 px-6 py-12"
      } ${className}`}
    >
      <span
        aria-hidden
        className={`flex items-center justify-center rounded-full bg-primary/10 text-primary ${
          compact ? "h-11 w-11 [&>svg]:h-5 [&>svg]:w-5" : "h-14 w-14 [&>svg]:h-7 [&>svg]:w-7"
        }`}
      >
        {icon}
      </span>
      <p className={`font-semibold ${compact ? "text-base" : "text-lg"}`}>{title}</p>
      {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
