"use client";

import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import {
  instructionKeys,
  instructionLabels,
  MAX_EXPECTED_NOTE,
  OTHER_COURIER,
  parseExpectedParcel,
  type ExpectedParcelFields,
} from "@/lib/parcels";
import type { ParcelCourier } from "@/types/site";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ActionResult, ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { DateField } from "@/components/ui/DateField";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { useActionState } from "react";
import { LetterChoice } from "./LetterChoice";

type ExpectState = ActionResult & { fieldErrors?: Partial<Record<keyof ExpectedParcelFields, string>> };

type FormProps = {
  couriers: ParcelCourier[];
  /** "AAAA-MM-DD" en la zona del condominio. */
  today: string;
  action: (state: ExpectState, formData: FormData) => Promise<ExpectState>;
  term?: BoothTerm;
};

/** El vecino anuncia lo que espera y qué debe hacer la caseta: recibirla, darle importancia o no recibirla. */
export function ExpectedParcelForm({ couriers, today, action, term = DEFAULT_BOOTH_TERM }: FormProps) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as ExpectState);
  const { values, errors, validate, change, setValues, submitTo } = useValidatedFields<
    ExpectedParcelFields,
    keyof ExpectedParcelFields
  >(
    { courier: "", courierOther: "", expectedOn: today, letter: "", instruction: "receive", note: "" },
    (next) => {
      const parsed = parseExpectedParcel(next, { couriers, today });
      return parsed.ok ? {} : parsed.fieldErrors;
    },
    state,
  );
  const letter = values.letter === "on";
  return (
    <form onSubmit={submitTo(formAction)} noValidate className="space-y-4">
      <LetterChoice
        legend="Qué esperas"
        name="letter"
        letter={letter}
        onChange={(next) => change("letter", next ? "on" : "")}
      />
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
        <DateField
          id="expected-on"
          name="expectedOn"
          label="Qué día llega"
          hint="Si no lo sabes, deja el de hoy."
          required
          min={today}
          today={today}
          value={values.expectedOn}
          error={errors.expectedOn}
          onValueChange={(value) => change("expectedOn", value)}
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
      {letter ? (
        <p className="text-sm text-muted">
          {boothText(
            "Una carta certificada tiene plazos: la conserjería la ve como importante y te avisamos apenas llegue.",
            term,
          )}
        </p>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">{boothText("Qué debe hacer la conserjería", term)}</legend>
          {instructionKeys.map((key) => (
            <label
              key={key}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-control bg-background px-4 py-2 transition-colors has-checked:border-primary has-checked:bg-primary/8 has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="instruction"
                value={key}
                checked={values.instruction === key}
                onChange={() => change("instruction", key)}
                className="h-5 w-5 shrink-0 accent-primary"
              />
              <span>
                <span className="block font-semibold">{instructionLabels[key].label}</span>
                <span className="block text-sm text-muted">{instructionLabels[key].hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <TextField
        id="expected-note"
        name="note"
        label={
          <>
            Cómo reconocerla <span className="font-normal text-muted">(opcional)</span>
          </>
        }
        placeholder={letter ? "Ej: Del banco" : "Ej: Pedido 1234"}
        autoComplete="off"
        maxLength={MAX_EXPECTED_NOTE}
        value={values.note}
        error={errors.note}
        onChange={(event) => change("note", event.target.value)}
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : "Avisar"}
      </button>
    </form>
  );
}

type ListProps = {
  items: { id: string; label: string; detail?: string }[];
  /** Recibe `id`. */
  removeAction: ResultAction;
};

/** Las que anunció y aún no llegan. Se borran solas al registrarse la encomienda. */
export function ExpectedParcelList({ items, removeAction }: ListProps) {
  return (
    <ul aria-label="Encomiendas que esperas" className="divide-y divide-border rounded-2xl border border-border">
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">
          <span className="min-w-0">
            <span className="block">{item.label}</span>
            {item.detail && <span className="block text-sm text-muted">{item.detail}</span>}
          </span>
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
