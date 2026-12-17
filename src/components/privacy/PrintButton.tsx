"use client";

import { PrinterIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/Tooltip";

/** Abre la impresión del navegador: botón de solo ícono, discreto junto a lo que se imprime, y no sale impreso. */
export function PrintButton({ label }: { label: string }) {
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
