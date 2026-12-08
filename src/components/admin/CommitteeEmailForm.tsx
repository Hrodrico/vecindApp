"use client";

import { idle, type ResultAction } from "@/components/ui/action-result";
import { TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useNotifyResult } from "@/components/ui/useNotifyResult";
import { useActionState } from "react";

type Props = {
  /** Correo guardado; vacío si aún no se carga. */
  email: string | null;
  /** "Copia al comité" encendida: sin correo, avisa que no llegará ninguna copia. */
  copyEnabled: boolean;
  /** Recibe `email` (vacío lo borra). */
  action: ResultAction;
};

/**
 * Correo compartido del comité (no son cuentas de la app): recibe copia de las solicitudes. Se guarda en
 * el grupo del comité del directorio, así hay un solo lugar. Lo cambian el comité, la administración y el
 * super administrador.
 */
export function CommitteeEmailForm({ email, copyEnabled, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  useNotifyResult(state);

  return (
    <form action={formAction} className="space-y-3 rounded-2xl bg-surface p-4">
      <TextField
        id="committee-email"
        name="email"
        type="email"
        label="Correo del comité"
        defaultValue={email ?? ""}
        placeholder="comite@ejemplo.cl"
        autoComplete="off"
        hint="El correo que lee todo el comité; es el mismo de su grupo en el directorio. Déjalo vacío para no enviar copias."
      />
      {copyEnabled && !email && (
        <p className="text-sm font-medium text-danger">
          &quot;Copia al comité&quot; está encendida, pero falta el correo: las solicitudes llegan solo a la
          administración.
        </p>
      )}
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : "Guardar correo"}
      </button>
    </form>
  );
}
