import type { ReactNode } from "react";

/**
 * * Ancho máximo del contenido. Va como prop y no en `className`: con las dos clases `max-w-*` a la vez gana la que
 * * Tailwind escribe después en el CSS, no la última del atributo, y las páginas angostas quedaban a todo el ancho.
 */
const widths = {
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
} as const;

type Props = {
  children: ReactNode;
  /** Formularios y lectura, angostos; listados y grillas, el ancho por defecto. */
  width?: keyof typeof widths;
  className?: string;
};

export function Container({ children, width = "6xl", className = "" }: Props) {
  return <div className={`mx-auto w-full ${widths[width]} px-4 sm:px-6 ${className}`}>{children}</div>;
}
