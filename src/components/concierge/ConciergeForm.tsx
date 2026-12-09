"use client";

import { useActionState } from "react";
import { parseConcierge, pinError, pinInput, type ConciergeField } from "@/lib/concierges";
import { nameInput } from "@/lib/form-schemas";
import { TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { RutField } from "@/components/ui/RutField";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { ConciergeAction } from "./types";

type Fields = { rut: string; firstName: string; lastName: string; pin: string; pinRepeat: string };
type Field = ConciergeField | "pinRepeat";

type Props = {
  action: ConciergeAction;
  /** Datos fijos, ej: `{ intent: "update", id }`. */
  extra?: Record<string, string>;
  initial?: Pick<Fields, "rut" | "firstName" | "lastName">;
  /** Con PIN: el reemplazo que se registra en la caseta elige el suyo (y lo repite). */
  pinLength?: number;
  submitLabel: string;
  pendingLabel?: string;
  idPrefix: string;
};

const empty = { rut: "", firstName: "", lastName: "" };

/**
 * RUT, nombre y apellido de un conserje: lo carga la gestión o, con `pinLength`, se registra un reemplazo en la
 * caseta. El nombre queda con mayúscula inicial y el RUT es la clave (no se repite).
 */
export function ConciergeForm({
  action,
  extra = {},
  initial = empty,
  pinLength,
  submitLabel,
  pendingLabel = "Guardando…",
  idPrefix,
}: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const check = (values: Fields): Partial<Record<Field, string>> => {
    const parsed = parseConcierge(values);
    const errors: Partial<Record<Field, string>> = parsed.ok ? {} : { ...parsed.fieldErrors };
    if (pinLength) {
      errors.pin = pinError(values.pin, pinLength) ?? undefined;
      if (!errors.pin && values.pinRepeat !== values.pin) errors.pinRepeat = "Los PIN no coinciden.";
    }
    return errors;
  };
  const { values, errors, validate, change, submitTo } = useValidatedFields<Fields, Field>(
    { ...initial, pin: "", pinRepeat: "" },
    check,
    state,
  );
  const id = (field: Field) => `${idPrefix}-${field}`;

  return (
    <form onSubmit={submitTo(formAction, extra)} noValidate className="space-y-4">
      <RutField
        id={id("rut")}
        name="rut"
        autoComplete="off"
        label="RUT"
        placeholder="12.345.678-5"
        value={values.rut}
        error={errors.rut}
        onValueChange={(value) => change("rut", value)}
        onBlur={() => validate("rut")}
        className="max-w-xs"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={id("firstName")}
          name="firstName"
          label="Nombre"
          autoComplete="off"
          value={values.firstName}
          error={errors.firstName}
          onChange={(e) => change("firstName", nameInput(e.target.value))}
          onBlur={() => validate("firstName")}
        />
        <TextField
          id={id("lastName")}
          name="lastName"
          label="Apellido"
          autoComplete="off"
          value={values.lastName}
          error={errors.lastName}
          onChange={(e) => change("lastName", nameInput(e.target.value))}
          onBlur={() => validate("lastName")}
        />
      </div>
      {pinLength && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={id("pin")}
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            label="Tu PIN"
            hint={`${pinLength} dígitos. Lo usarás en cada turno: no lo compartas.`}
            clearLabel="Borrar el PIN"
            maxLength={pinLength}
            value={values.pin}
            error={errors.pin}
            onChange={(e) => change("pin", pinInput(e.target.value, pinLength))}
            onBlur={() => validate("pin")}
          />
          <TextField
            id={id("pinRepeat")}
            name="pinRepeat"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            label="Repite el PIN"
            clearLabel="Borrar el PIN repetido"
            maxLength={pinLength}
            value={values.pinRepeat}
            error={errors.pinRepeat}
            onChange={(e) => change("pinRepeat", pinInput(e.target.value, pinLength))}
            onBlur={() => validate("pinRepeat")}
          />
        </div>
      )}
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}
