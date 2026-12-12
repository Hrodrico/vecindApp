"use client";

import { OTHER_COURIER, parseExpectedParcel, type ExpectedParcelFields } from "@/lib/parcels";
import type { ParcelCourier } from "@/types/site";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ActionResult, ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { useActionState } from "react";

type ExpectState = ActionResult & { fieldErrors?: Partial<Record<keyof ExpectedParcelFields, string>> };

type FormProps = {
  couriers: ParcelCourier[];
  /** "AAAA-MM-DD" en la zona del condominio. */
  today: string;
  action: (state: ExpectState, formData: FormData) => Promise<ExpectState>;
};

/** El vecino anuncia que espera una encomienda: la caseta lo ve al registrar algo para su casa. */
export function ExpectedParcelForm({ couriers, today, action }: FormProps) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as ExpectState);
  const { values, errors, validate, change, setValues, submitTo } = useValidatedFields<
    ExpectedParcelFields,
    keyof ExpectedParcelFields
  >(
    { courier: "", courierOther: "", expectedOn: today },
    (next) => {
      const parsed = parseExpectedParcel(next, { couriers, today });
      return parsed.ok ? {} : parsed.fieldErrors;
    },
    state,
  );
  return (
    <form onSubmit={submitTo(formAction)} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="expected-courier"
          name="courier"
          label="Empresa"
          value={values.courier}
          error={errors.courier}
          onChange={(event) => {
            const next = { ...values, courier: event.target.value, courierOther: "" };
            setValues(next);
            if (errors.courier) validate("courier", next);
          }}
          onBlur={() => validate("courier")}
        >
          <option value="" disabled>
            Elige la empresa
          </option>
          {couriers.map((courier) => (
            <option key={courier.id} value={courier.id}>
              {courier.label}
            </option>
          ))}
          <option value={OTHER_COURIER}>Otra</option>
        </SelectField>
        <TextField
          id="expected-on"
          name="expectedOn"
          type="date"
          label="Qué día llega"
          min={today}
          value={values.expectedOn}
          error={errors.expectedOn}
          onChange={(event) => change("expectedOn", event.target.value)}
          onBlur={() => validate("expectedOn")}
        />
        {values.courier === OTHER_COURIER && (
          <TextField
            id="expected-courier-other"
            name="courierOther"
            label="¿Qué empresa?"
            autoComplete="off"
            value={values.courierOther}
            error={errors.courierOther}
            onChange={(event) => change("courierOther", event.target.value)}
            onBlur={() => validate("courierOther")}
          />
        )}
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : "Avisar"}
      </button>
    </form>
  );
}

type ListProps = {
  items: { id: string; label: string }[];
  /** Recibe `id`. */
  removeAction: ResultAction;
};

/** Las que anunció y aún no llegan. Se borran solas al registrarse la encomienda. */
export function ExpectedParcelList({ items, removeAction }: ListProps) {
  return (
    <ul aria-label="Encomiendas que esperas" className="divide-y divide-border rounded-2xl border border-border">
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">
          <span>{item.label}</span>
          <ActionForm action={removeAction}>
            <input type="hidden" name="id" value={item.id} />
            <button type="submit" aria-label={`Quitar: ${item.label}`} className={buttonClass("secondary", "sm")}>
              Quitar
            </button>
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}
