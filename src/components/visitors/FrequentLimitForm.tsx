"use client";

import { useActionState } from "react";
import type { ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/FormField";

type Props = {
  limit: number;
  /** Recibe `limit`. */
  action: ResultAction;
};

/** Cuántas visitas frecuentes (pendientes y aprobadas) puede tener cada vivienda. */
export function FrequentLimitForm({ limit, action }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <TextField
        id="frequent-limit"
        name="limit"
        type="number"
        inputMode="numeric"
        min={1}
        max={50}
        label="Visitas frecuentes por vivienda"
        defaultValue={String(limit)}
        className="w-40"
        required
      />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-full bg-primary px-6 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
      >
        Guardar
      </button>
      <div className="basis-full">
        <FormMessage state={state} />
      </div>
    </form>
  );
}
