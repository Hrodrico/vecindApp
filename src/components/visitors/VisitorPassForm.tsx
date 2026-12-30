"use client";

import { useActionState, useState } from "react";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { phoneInput } from "@/lib/contact";
import { MAX_NAME, nameInput } from "@/lib/form-schemas";
import {
  MAX_PASS_PLATES,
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
import { PlusIcon } from "@/components/ui/icons";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import { PlateField } from "@/components/ui/PlateField";
import { RutField } from "@/components/ui/RutField";
import { useValidatedFields } from "@/components/ui/useValidatedFields";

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

const checkRow = "mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm";
const checkbox = "h-5 w-5 shrink-0 accent-primary";
const kindCard =
  "flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3 transition has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-primary";

/** Una visita trae una sola; una empresa, hasta MAX_PASS_PLATES. */
const plateFields = ["plate", "plate2", "plate3"] as const;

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
  const foreign = values.foreignDocument === "on";
  const foreignPlate = values.foreignPlate === "on";
  const skipCall = values.skipCall === "on";
  const isCompany = values.kind === "company";
  const plates = plateFields.slice(0, isCompany ? plateCount : 1);
  const toggle = (name: "foreignDocument" | "foreignPlate", related: "rut" | "plate", checked: boolean) => {
    const next = { ...values, [name]: checked ? "on" : "" };
    setValues(next);
    for (const field of related === "plate" ? plates : [related]) if (next[field]) validate(field, next);
  };

  return (
    <form onSubmit={submitTo(formAction)} noValidate className="space-y-4">
      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">A quién esperas</legend>
        <div className="grid grid-cols-2 gap-2">
          {[
            { value: "visit", label: "Visita", hint: "Familia o amigos" },
            { value: "company", label: "Empresa", hint: "Un trabajo en tu casa" },
          ].map((option) => (
            <label key={option.value} className={kindCard}>
              <input
                type="radio"
                name="kind"
                value={option.value}
                checked={values.kind === option.value}
                onChange={() => change("kind", option.value)}
                aria-label={option.label}
                aria-describedby={`pass-kind-${option.value}`}
                className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
              />
              <span aria-hidden>
                <span className="block font-semibold">{option.label}</span>
                <span id={`pass-kind-${option.value}`} className="block text-sm text-muted">
                  {option.hint}
                </span>
              </span>
            </label>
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
        <div>
          <RutField
            id="pass-rut"
            name="rut"
            autoComplete="off"
            label={`${foreign ? "Pasaporte o documento" : "RUT"}${isCompany ? " del encargado" : ""}`}
            hint={boothText("La conserjería se lo pregunta al llegar.", term)}
            placeholder={foreign ? "AAB123456" : "12.345.678-5"}
            value={values.rut}
            error={errors.rut}
            foreign={foreign}
            onValueChange={(value) => change("rut", value)}
            onBlur={() => validate("rut")}
          />
          <label className={checkRow}>
            <input
              type="checkbox"
              name="foreignDocument"
              checked={foreign}
              onChange={(event) => toggle("foreignDocument", "rut", event.target.checked)}
              className={checkbox}
            />
            Es extranjero (sin RUT chileno)
          </label>
        </div>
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
        <div>
          <div className="space-y-4">
            {plates.map((name, index) => (
              <PlateField
                key={name}
                id={`pass-${name}`}
                name={name}
                label={
                  index > 0 ? (
                    `Patente ${index + 1}`
                  ) : (
                    <>
                      Patente{" "}
                      <span className="font-normal text-muted">
                        {isCompany ? "(si la sabes)" : "(si viene en vehículo)"}
                      </span>
                    </>
                  )
                }
                placeholder={foreignPlate ? "AB123CD" : "BBCC-12"}
                value={values[name]}
                error={errors[name]}
                foreign={foreignPlate}
                onValueChange={(value) => change(name, value)}
                onBlur={() => validate(name)}
              />
            ))}
            {isCompany && plateCount < MAX_PASS_PLATES && (
              <button
                type="button"
                onClick={() => {
                  // * Con la última, el botón desaparece: el foco va al campo que apareció.
                  moveFocusIfLost(() => document.getElementById(`pass-${plateFields[plateCount]}`));
                  setPlateCount(plateCount + 1);
                }}
                className={buttonClass("secondary", "sm")}
              >
                <PlusIcon aria-hidden className="h-4 w-4 shrink-0" />
                Otra patente
              </button>
            )}
          </div>
          <label className={checkRow}>
            <input
              type="checkbox"
              name="foreignPlate"
              checked={foreignPlate}
              onChange={(event) => toggle("foreignPlate", "plate", event.target.checked)}
              className={checkbox}
            />
            {isCompany ? "Patentes extranjeras" : "Patente extranjera"}
          </label>
        </div>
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
        <div className="space-y-2">
          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 font-semibold">
            <input
              type="checkbox"
              name="skipCall"
              checked={skipCall}
              onChange={(event) => change("skipCall", event.target.checked ? "on" : "")}
              aria-describedby={skipCall ? "pass-skip-call" : undefined}
              className={checkbox}
            />
            No me llamen cuando llegue
          </label>
          {skipCall && (
            <Alert severity="warning" id="pass-skip-call">
              {boothText(
                "La conserjería revisará su RUT y la dejará entrar sin llamarte; solo te llamará si llega otra persona u otro vehículo. Cuando ya esté adentro, te avisaremos en la app. Eres responsable de a quién le envías el QR.",
                term,
              )}
            </Alert>
          )}
        </div>
      )}
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : isCompany ? "Autorizar empresa" : "Autorizar visita"}
      </button>
    </form>
  );
}
