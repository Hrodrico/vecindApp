"use client";

import { useState } from "react";

type Props = {
  value: string;
  /** Nombre accesible, ej: "Copiar número de cuenta". */
  label: string;
};

/** Copia un valor al portapapeles (ej: número de cuenta para transferir) y confirma con "Copiado". */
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

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      className="min-h-11 shrink-0 rounded-full border border-border px-3 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none"
    >
      <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
    </button>
  );
}
