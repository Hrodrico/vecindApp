import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "./button-styles";

type Tool = {
  href: string;
  label: string;
  icon: ReactNode;
  /** Abre en otra pestaña: páginas fuera de la app, sin forma de volver (ej: el aviso de privacidad). */
  newTab?: boolean;
  /** Descarga un archivo (ej: el CSV de los indicadores): un enlace común, sin la navegación de Next. */
  download?: boolean;
};

type Props = {
  /** Nombre de la barra para el lector de pantalla, ej: "Herramientas del muro". */
  label: string;
  items: Tool[];
};

/**
 * * Accesos a otras páginas del módulo que se usan de vez en cuando (Etiquetas y Próximo evento del muro, el
 * * libro de visitas frecuentes): botones con ícono bajo el título, aparte de los formularios.
 */
export function PageTools({ label, items }: Props) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => {
        const content = (
          <>
            <span aria-hidden className="h-4 w-4 shrink-0 text-primary [&>svg]:h-4 [&>svg]:w-4">
              {item.icon}
            </span>
            {item.label}
            {item.newTab && <span className="sr-only"> (se abre en otra pestaña)</span>}
          </>
        );
        return item.download ? (
          <a key={item.href} href={item.href} download className={buttonClass("secondary", "sm")}>
            {content}
          </a>
        ) : (
          <Link
            key={item.href}
            href={item.href}
            className={buttonClass("secondary", "sm")}
            {...(item.newTab && { target: "_blank", rel: "noopener" })}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
