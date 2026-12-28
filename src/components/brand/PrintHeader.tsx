import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";

type Props = {
  /** De quién es la hoja, ej: "Condominio Santa Herminia IV". */
  name: string;
  /** Símbolo del condominio (`config.branding.mark`); sin él, va solo el texto. */
  mark?: string;
  title: string;
  /** Para qué sirve, en una frase. */
  subtitle?: string;
  /** Ej: "Edición 2027". */
  edition?: string;
  /** El botón de imprimir. */
  children?: ReactNode;
};

/**
 * * El encabezado de una hoja que se imprime: el símbolo, de quién es, el título, para qué sirve y una línea. Sin
 * * fondos, para gastar poca tinta.
 * ! El símbolo es un fondo recortado (`BrandMark`): sin `print-color-adjust` el navegador no lo imprime.
 */
export function PrintHeader({ name, mark, title, subtitle, edition, children }: Props) {
  return (
    <header className="flex flex-col gap-4 border-b-2 border-primary pb-5 sm:flex-row sm:items-center print:flex-row print:items-center print:pb-3">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {mark && (
          <BrandMark
            src={mark}
            className="h-16 w-16 shrink-0 bg-primary [print-color-adjust:exact] sm:h-20 sm:w-20 print:h-16 print:w-16"
          />
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted">{[name, edition].filter(Boolean).join(" · ")}</p>
          <h1 className="text-3xl font-bold tracking-tight text-primary">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        </div>
      </div>
      {children}
    </header>
  );
}
