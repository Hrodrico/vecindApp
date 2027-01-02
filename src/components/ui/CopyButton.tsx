"use client";

import { useEffect, useRef, useState } from "react";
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
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      // * Al copiar de nuevo, la confirmación parte otra vez: no la corta el tiempo de la anterior.
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // * Sin permiso de portapapeles: el valor sigue visible para copiarlo a mano.
    }
  }

  const Icon = copied ? CheckIcon : CopyIcon;
  return (
    <>
      <Tooltip label={copied ? "Copiado" : label}>
        <button
          type="button"
          onClick={copy}
          aria-label={label}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-control transition hover:border-accent hover:bg-accent/15"
        >
          <Icon aria-hidden="true" className={`h-5 w-5 ${copied ? "text-primary" : ""}`} />
        </button>
      </Tooltip>
      {/* * Fuera del botón: adentro, su nombre (aria-label) tapa el texto y el lector puede no leerlo. */}
      <span aria-live="polite" className="sr-only">
        {copied ? "Copiado" : ""}
      </span>
    </>
  );
}
