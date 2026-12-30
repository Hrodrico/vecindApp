"use client";

import { useActionState, useState } from "react";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { phoneInput } from "@/lib/contact";
import { MAX_NAME, nameInput } from "@/lib/form-schemas";
import {
  parseVisitorPass,
  type VisitorPassErrors,
  type VisitorPassField,
  type VisitorPassFields,
} from "@/lib/visitor-passes";
import { Alert } from "@/components/ui/Alert";
import type { ActionResult } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { KindOption } from "./KindOption";
import { PassDocumentField, PassPlateFields, PassSkipCallField, plateFields } from "./VisitorPassFields";

export type VisitorPassFormState = ActionResult & { fieldErrors?: VisitorPassErrors };

type Props = {
  /** Recibe los campos de `VisitorPassFields`. */
  action: (state: VisitorPassFormState, formData: FormData) => Promise<VisitorPassFormState>;
  unitId: string;
  /** Los días que se pueden elegir; el primero es hoy ("AAAA-MM-DD"). */
  days: { value: string; label: string }[];
  /** El condominio no registra el teléfono de las visitas: no se pregunta. */
  hidePhone?: boolean;
  term?: BoothTerm;
};

/**
 * Autorizar por adelantado a una visita (los datos de quien conduce, el día y si la caseta debe llamar) o a una
 * empresa que hará un trabajo en la casa (el encargado, sus patentes y el primer día; la caseta siempre llama).
 */
export function VisitorPassForm({ action, unitId, days, hidePhone = false, term = DEFAULT_BOOTH_TERM }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as VisitorPassFormState);
  const today = days[0]?.value ?? "";
  const [plateCount, setPlateCount] = useState(1);
  const { values, setValues, errors, validate, change, submitTo } = useValidatedFields<
    VisitorPassFields,
    VisitorPassField
  >(
    {
      kind: "visit",
      company: "",
      firstName: "",
      lastName: "",
      rut: "",
      foreignDocument: "",
      plate: "",
      plate2: "",
      plate3: "",
      foreignPlate: "",
      phone: "",
      visitOn: today,
      skipCall: "",
    },
    (next) => {
      const parsed = parseVisitorPass(next, { unitId, today });
      return parsed.ok ? {} : parsed.fieldErrors;
    },
    state,
    { onSuccess: () => setPlateCount(1) },
  );
  const isCompany = values.kind === "company";
  const plates = plateFields.slice(0, isCompany ? plateCount : 1);
  const toggle = (name: "foreignDocument" | "foreignPlate", related: "rut" | "plate", checked: boolean) => {
    const next = { ...values, [name]: checked ? "on" : "" };
    setValues(next);
    for (const field of related === "plate" ? plates : [related]) if (next[field]) validate(field, next);
  };

  const fields = { values, errors, change, validate, isCompany };

  return (
    <form onSubmit={submitTo(formAction)} noValidate className="space-y-4">
      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">A quién esperas</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 sm:grid-cols-2">
          {[
            { value: "visit", label: "Visita", hint: "Familia o amigos" },
            { value: "company", label: "Empresa", hint: "Un trabajo en tu casa" },
          ].map((option) => (
            <KindOption
              key={option.value}
              idPrefix="pass-kind"
              option={option}
              checked={values.kind === option.value}
              onSelect={() => change("kind", option.value)}
            />
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-muted">
        {isCompany
          ? boothText(
              "Anota a la persona a cargo. Basta con autorizar el primer día: después, la conserjería los encuentra en su registro.",
              term,
            )
          : "Si vienen varias personas en un vehículo, basta con los datos de quien conduce. Para cada vehículo, una autorización."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {isCompany && (
          <div className="sm:col-span-2">
            <TextField
              id="pass-company"
              name="company"
              label="Nombre de la empresa"
              autoComplete="off"
              maxLength={MAX_NAME}
              placeholder="Aires Sur"
              clearLabel="Borrar la empresa"
              value={values.company}
              error={errors.company}
              onChange={(event) => change("company", event.target.value)}
              onBlur={() => validate("company")}
            />
          </div>
        )}
        <TextField
          id="pass-first-name"
          name="firstName"
          label={isCompany ? "Nombre del encargado" : "Nombre"}
          autoComplete="off"
          value={values.firstName}
          error={errors.firstName}
          onChange={(event) => change("firstName", nameInput(event.target.value))}
          onBlur={() => validate("firstName")}
        />
        <TextField
          id="pass-last-name"
          name="lastName"
          label={isCompany ? "Apellido del encargado" : "Apellido"}
          autoComplete="off"
          value={values.lastName}
          error={errors.lastName}
          onChange={(event) => change("lastName", nameInput(event.target.value))}
          onBlur={() => validate("lastName")}
        />
        <PassDocumentField
          {...fields}
          term={term}
          onForeignChange={(checked) => toggle("foreignDocument", "rut", checked)}
        />
        {!hidePhone && (
          <TextField
            id="pass-phone"
            name="phone"
            type="tel"
            label={
              <>
                Teléfono <span className="font-normal text-muted">(opcional)</span>
              </>
            }
            autoComplete="off"
            inputMode="tel"
            placeholder="9 1234 5678"
            hint="Si es extranjero, con + y el código de su país."
            clearLabel="Borrar el teléfono"
            value={values.phone}
            error={errors.phone}
            onChange={(event) => change("phone", phoneInput(event.target.value))}
            onBlur={() => validate("phone")}
          />
        )}
        <PassPlateFields
          {...fields}
          plates={plates}
          onAddPlate={() => setPlateCount(plateCount + 1)}
          onForeignChange={(checked) => toggle("foreignPlate", "plate", checked)}
        />
        <SelectField
          id="pass-day"
          name="visitOn"
          label={isCompany ? "Qué día empiezan" : "Qué día viene"}
          hint={isCompany ? "Si no vienen ese día, autorízalos de nuevo." : "El QR sirve solo ese día y una sola vez."}
          value={values.visitOn}
          error={errors.visitOn}
          onChange={(event) => change("visitOn", event.target.value)}
        >
          {days.map((day) => (
            <option key={day.value} value={day.value}>
              {day.label}
            </option>
          ))}
        </SelectField>
      </div>
      {isCompany ? (
        <Alert severity="info">
          {boothText(
            "La conserjería te llamará siempre que lleguen, para que los recibas. No necesitan QR. La administración sabrá que los autorizaste, pero no tiene que aprobarlo.",
            term,
          )}
        </Alert>
      ) : (
        <PassSkipCallField
          checked={values.skipCall === "on"}
          onChange={(checked) => change("skipCall", checked ? "on" : "")}
          term={term}
        />
      )}
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : isCompany ? "Autorizar empresa" : "Autorizar visita"}
      </button>
    </form>
  );
}
