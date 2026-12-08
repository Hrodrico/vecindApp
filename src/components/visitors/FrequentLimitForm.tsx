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
        className="min-h-11 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
      >
        Guardar
      </button>
      <div className="basis-full">
        <FormMessage state={state} />
      </div>
    </form>
  );
}
