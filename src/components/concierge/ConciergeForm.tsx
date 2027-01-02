"use client";

import { useActionState } from "react";
import { conciergeKindLabels, parseConcierge, pinError, type ConciergeField } from "@/lib/concierges";
import type { ConciergeKind } from "@/types/content";
import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { NameFields } from "@/components/ui/NameFields";
import { RutField } from "@/components/ui/RutField";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { ConciergeAction } from "./types";
import { PinField } from "./PinField";

type Fields = { rut: string; firstName: string; lastName: string; pin: string; pinRepeat: string; kind: string };
type Field = ConciergeField | "pinRepeat" | "kind";

type Props = {
  action: ConciergeAction;
  /** Datos fijos, ej: `{ intent: "update", id }`. */
  extra?: Record<string, string>;
  initial?: Pick<Fields, "rut" | "firstName" | "lastName">;
  /** Con él se elige si es titular o reemplazo (en la caseta no se pregunta: quien se registra es reemplazo). */
  kind?: ConciergeKind;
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
  kind,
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
    { ...initial, pin: "", pinRepeat: "", kind: kind ?? "" },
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
      <NameFields id={id} values={values} errors={errors} onChange={change} onBlur={(field) => validate(field)} />
      {kind && (
        <SelectField
          id={id("kind")}
          name="kind"
          label="Tipo"
          value={values.kind}
          onChange={(event) => change("kind", event.target.value)}
          className="max-w-xs"
        >
          {Object.entries(conciergeKindLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      )}
      {pinLength && (
        <div className="space-y-4">
          <PinField
            id={id("pin")}
            name="pin"
            label="Tu PIN"
            revealLabel="Mostrar tu PIN"
            length={pinLength}
            hint={`${pinLength} dígitos. Lo usarás en cada turno: no lo compartas.`}
            value={values.pin}
            error={errors.pin}
            onChange={(value) => change("pin", value)}
            onBlur={() => validate("pin")}
          />
          <PinField
            id={id("pinRepeat")}
            name="pinRepeat"
            label="Repite el PIN"
            revealLabel="Mostrar el PIN repetido"
            length={pinLength}
            value={values.pinRepeat}
            error={errors.pinRepeat}
            onChange={(value) => change("pinRepeat", value)}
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
