"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { phoneInput } from "@/lib/contact";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { TextField } from "@/components/ui/FormField";
import { PencilIcon } from "@/components/ui/icons";
import { useNotifyResult } from "@/components/ui/useNotifyResult";

type Props = {
  /** Celular guardado ("9 1234 5678"); vacío si aún no tiene. */
  phone: string;
  /** Recibe `phone`. */
  action: ResultAction;
  /** Qué pasa al guardarlo (ej: a quién se avisa). */
  hint: string;
};

const motion =
  "transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none";
const outlineButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-semibold ${motion} not-disabled:hover:border-accent not-disabled:hover:bg-accent/15`;

/**
 * Celular de la persona: se ve como un dato más y lo cambia ella misma con "Editar" (por robo, extravío o
 * cambio de número). Sin celular guardado parte editando: es obligatorio.
 */
export function PhoneForm({ phone, action, hint }: Props) {
  const [editing, setEditing] = useState(!phone);
  const [value, setValue] = useState(phone);
  // * Lo último guardado: "Cancelar" vuelve a eso.
  const [saved, setSaved] = useState(phone);
  // * El foco sigue al cambio: al editar, al campo; al guardar o cancelar, de vuelta a "Editar".
  const editRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const toggled = useRef(false);
  const [state, formAction, pending] = useActionState(async (prev: ActionResult, formData: FormData) => {
    const result = await action(prev, formData);
    if (result.status === "success") {
      setSaved(String(formData.get("phone") ?? ""));
      toggled.current = true;
      setEditing(false);
    }
    return result;
  }, idle);
  useNotifyResult(state);

  useEffect(() => {
    if (!toggled.current) return;
    toggled.current = false;
    (editing ? fieldRef.current : editRef.current)?.focus();
  }, [editing]);
  const toggle = (next: boolean) => {
    toggled.current = true;
    setEditing(next);
  };

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="min-w-0">
          <p className="text-muted">Celular</p>
          <p className="font-semibold">{value}</p>
        </div>
        <button
          ref={editRef}
          type="button"
          aria-label="Editar celular"
          onClick={() => toggle(true)}
          className={`${outlineButton} shrink-0`}
        >
          <PencilIcon className="h-4 w-4 shrink-0" />
          Editar
        </button>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <TextField
        ref={fieldRef}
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
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          disabled={pending}
          className={`min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground ${motion} not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground sm:w-auto`}
        >
          {pending ? "Guardando…" : "Guardar celular"}
        </button>
        {saved && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setValue(saved);
              toggle(false);
            }}
            className={`${outlineButton} w-full px-6 sm:w-auto`}
          >
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
