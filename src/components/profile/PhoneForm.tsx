"use client";

import { useActionState, useState } from "react";
import { phoneInput } from "@/lib/contact";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { TextField } from "@/components/ui/FormField";
import { useNotifyResult } from "@/components/ui/useNotifyResult";

type Props = {
  /** Celular guardado ("9 1234 5678"); vacío si aún no tiene. */
  phone: string;
  /** Recibe `phone`. */
  action: ResultAction;
  /** Qué pasa al guardarlo (ej: a quién se avisa). */
  hint: string;
};

/** Celular de la persona: lo cambia ella misma (por robo, extravío o cambio de número). */
export function PhoneForm({ phone, action, hint }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  useNotifyResult(state);
  const [value, setValue] = useState(phone);

  return (
    <form action={formAction} className="space-y-3">
      <TextField
        id="own-phone"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        label="Celular"
        placeholder="9 1234 5678"
        value={value}
        onChange={(event) => setValue(phoneInput(event.target.value))}
        error={state.status === "error" ? state.message : undefined}
        hint={hint}
        required
      />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:w-auto"
      >
        {pending ? "Guardando…" : "Guardar celular"}
      </button>
    </form>
  );
}
