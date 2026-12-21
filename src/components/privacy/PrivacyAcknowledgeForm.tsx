"use client";

import { useState, type ReactNode } from "react";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionForm } from "@/components/ui/ActionForm";
import { buttonClass } from "@/components/ui/button-styles";
import { PRIVACY_ACKNOWLEDGE_FIELD } from "@/lib/privacy";

type Props = {
  /** Server Action que deja la constancia de lectura; vuelve a exigir la casilla. */
  action: ResultAction;
  /** Enlace al aviso completo, al lado del botón. */
  secondary: ReactNode;
};

/**
 * * Constancia de lectura del aviso de privacidad: la casilla habilita "Entendido".
 * ! Es una declaración de haberlo leído, no un consentimiento: la base legal es administrar el condominio.
 */
export function PrivacyAcknowledgeForm({ action, secondary }: Props) {
  const [checked, setChecked] = useState(false);
  return (
    <ActionForm action={action} className="flex flex-col gap-5">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-4">
        <input
          type="checkbox"
          name={PRIVACY_ACKNOWLEDGE_FIELD}
          required
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
        />
        <span>Declaro haber leído y entendido el aviso de privacidad.</span>
      </label>
      <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
        <button type="submit" disabled={!checked} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
          Entendido
        </button>
        {secondary}
      </div>
    </ActionForm>
  );
}
