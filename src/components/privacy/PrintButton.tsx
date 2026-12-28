"use client";

import { PrinterIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/button-styles";
import { Tooltip } from "@/components/ui/Tooltip";

type Props = {
  label: string;
  /** Texto a la vista (parte de `label`), donde imprimir es lo principal de la página. Sin él, va solo el ícono. */
  text?: string;
};

/** Abre la impresión del navegador, y no sale impreso. De solo ícono, discreto junto a lo que se imprime, o con texto. */
export function PrintButton({ label, text }: Props) {
  if (text) {
    return (
      <button
        type="button"
        onClick={() => window.print()}
        aria-label={label}
        className={`${buttonClass("primary")} shrink-0 print:hidden`}
      >
        <PrinterIcon aria-hidden="true" className="h-5 w-5" />
        {text}
      </button>
    );
  }
  return (
    <span className="print:hidden">
      <Tooltip label={label}>
        <button
          type="button"
          onClick={() => window.print()}
          aria-label={label}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-muted/70 transition hover:border-accent hover:bg-accent/15"
        >
          <PrinterIcon aria-hidden="true" className="h-5 w-5" />
        </button>
      </Tooltip>
    </span>
  );
}
