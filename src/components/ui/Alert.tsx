import type { HTMLAttributes, ReactNode } from "react";
import { InfoCircleFillIcon, WarningTriangleIcon } from "./icons";

export type AlertSeverity = "info" | "warning";

type Props = Omit<HTMLAttributes<HTMLDivElement>, "className"> & {
  /**
   * `info`: algo que conviene saber (ej: la solicitud queda pendiente, un módulo apagado).
   * `warning`: algo que exige atención antes de seguir, sin ser un error (ej: registrar sin identificar).
   * Los errores van en `FormMessage` o `FieldError`, en rojo.
   */
  severity: AlertSeverity;
  children: ReactNode;
  className?: string;
};

const styles: Record<AlertSeverity, { box: string; icon: string }> = {
  info: { box: "border-primary/30 bg-primary/8", icon: "text-primary" },
  warning: { box: "border-accent-text/60 bg-accent/30", icon: "text-accent-text" },
};

/** Aviso de información o advertencia, igual en toda la app: ícono, fondo suave y borde del mismo tono. */
export function Alert({ severity, children, className = "", ...rest }: Props) {
  const Icon = severity === "info" ? InfoCircleFillIcon : WarningTriangleIcon;
  return (
    <div
      data-severity={severity}
      className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${styles[severity].box} ${className}`}
      {...rest}
    >
      <Icon className={`mt-px h-5 w-5 shrink-0 ${styles[severity].icon}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
