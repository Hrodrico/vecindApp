"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/Tooltip";

type Props = {
  value: string;
  /** Nombre accesible y globo, ej: "Copiar número de cuenta". */
  label: string;
};

/**
 * Copia un valor al portapapeles (ej: número de cuenta para transferir): botón de solo ícono, que cambia al check
 * mientras confirma; el lector de pantalla oye "Copiado".
 */
export function CopyButton({ value, label }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // * Sin permiso de portapapeles: el valor sigue visible para copiarlo a mano.
    }
  }

  const Icon = copied ? CheckIcon : CopyIcon;
  return (
    <Tooltip label={copied ? "Copiado" : label}>
      <button
        type="button"
        onClick={copy}
        aria-label={label}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-muted/70 transition hover:border-accent hover:bg-accent/15"
      >
        <Icon aria-hidden="true" className={`h-5 w-5 ${copied ? "text-primary" : ""}`} />
        <span aria-live="polite" className="sr-only">
          {copied ? "Copiado" : ""}
        </span>
      </button>
    </Tooltip>
  );
}
