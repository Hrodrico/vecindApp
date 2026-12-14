"use client";

import { useActionState } from "react";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { phoneInput } from "@/lib/contact";
import { nameInput } from "@/lib/form-schemas";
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

/** Autorizar a una visita por adelantado: los datos de quien conduce, el día y si la caseta debe llamar. */
export function VisitorPassForm({ action, unitId, days, hidePhone = false, term = DEFAULT_BOOTH_TERM }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as VisitorPassFormState);
  const today = days[0]?.value ?? "";
  const { values, setValues, errors, validate, change, submitTo } = useValidatedFields<
    VisitorPassFields,
    VisitorPassField
  >(
    {
      firstName: "",
      lastName: "",
      rut: "",
      foreignDocument: "",
      plate: "",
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
  );
  const foreign = values.foreignDocument === "on";
  const foreignPlate = values.foreignPlate === "on";
  const skipCall = values.skipCall === "on";
  const toggle = (name: "foreignDocument" | "foreignPlate", related: "rut" | "plate", checked: boolean) => {
    const next = { ...values, [name]: checked ? "on" : "" };
    setValues(next);
    if (values[related]) validate(related, next);
  };

  return (
    <form onSubmit={submitTo(formAction)} noValidate className="space-y-4">
      <p className="text-sm text-muted">
        Si vienen varias personas en un vehículo, basta con los datos de quien conduce. Para cada vehículo, una
        autorización.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="pass-first-name"
          name="firstName"
          label="Nombre"
          autoComplete="off"
          value={values.firstName}
          error={errors.firstName}
          onChange={(event) => change("firstName", nameInput(event.target.value))}
          onBlur={() => validate("firstName")}
        />
        <TextField
          id="pass-last-name"
          name="lastName"
          label="Apellido"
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
            label={foreign ? "Pasaporte o documento" : "RUT"}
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
          <PlateField
            id="pass-plate"
            name="plate"
            label={
              <>
                Patente <span className="font-normal text-muted">(si viene en vehículo)</span>
              </>
            }
            placeholder={foreignPlate ? "AB123CD" : "BBCC-12"}
            value={values.plate}
            error={errors.plate}
            foreign={foreignPlate}
            onValueChange={(value) => change("plate", value)}
            onBlur={() => validate("plate")}
          />
          <label className={checkRow}>
            <input
              type="checkbox"
              name="foreignPlate"
              checked={foreignPlate}
              onChange={(event) => toggle("foreignPlate", "plate", event.target.checked)}
              className={checkbox}
            />
            Patente extranjera
          </label>
        </div>
        <SelectField
          id="pass-day"
          name="visitOn"
          label="Qué día viene"
          hint="El QR sirve solo ese día y una sola vez."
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
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : "Autorizar visita"}
      </button>
    </form>
  );
}
