"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";

type Option = { value: string; label: string };

export type VisitorFormState =
  | { status: "idle" }
  | { status: "error"; message: string }
  /** `entryId`: el ingreso registrado; cambia en cada éxito y limpia el formulario. */
  | { status: "success"; message: string; entryId: string };

type Props = {
  units: Option[];
  kinds: Option[];
  /** Dónde deja el vehículo. "visitor_spot" pide el estacionamiento; "none" no pide patente. */
  parkingOptions: Option[];
  spots: Option[];
  /** Server Action que recibe unitId, kind, firstName, lastName, rut, phone, plate, parking y spotId. */
  action: (state: VisitorFormState, formData: FormData) => Promise<VisitorFormState>;
};

const fieldClass = "h-12 w-full rounded-xl border border-border bg-background px-3 text-base";
const labelClass = "mb-1 block text-sm font-semibold";

/**
 * Registro de ingreso de una visita, para conserjería. El servidor valida y normaliza todo (RUT,
 * patente) y vincula la reserva si la visita ocupa un estacionamiento reservado por la vivienda.
 */
export function VisitorEntryForm({ units, kinds, parkingOptions, spots, action }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });

  // * startTransition: sin él, React reinicia el formulario al enviar y se pierde lo escrito si hay un error.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <div className="space-y-4">
      {/* * key: tras registrar un ingreso, el formulario parte de cero para la siguiente visita. */}
      <form
        key={state.status === "success" ? state.entryId : "form"}
        action={formAction}
        onSubmit={submit}
        className="space-y-5"
      >
        <Fields units={units} kinds={kinds} parkingOptions={parkingOptions} spots={spots} />
        <div aria-live="polite" className="min-h-6">
          {state.status !== "idle" && (
            <p
              role={state.status === "error" ? "alert" : "status"}
              className={state.status === "error" ? "font-semibold text-foreground" : "font-semibold text-primary"}
            >
              {state.message}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:active:scale-100 sm:w-auto"
        >
          {pending ? "Registrando…" : "Registrar ingreso"}
        </button>
      </form>
    </div>
  );
}

function Fields({ units, kinds, parkingOptions, spots }: Omit<Props, "action">) {
  const [parking, setParking] = useState(parkingOptions[0]?.value ?? "");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="visitor-unit" className={labelClass}>
            Vivienda a la que va
          </label>
          <select id="visitor-unit" name="unitId" required defaultValue="" className={fieldClass}>
            <option value="" disabled>
              Elige la vivienda
            </option>
            {units.map((unit) => (
              <option key={unit.value} value={unit.value}>
                {unit.label}
              </option>
            ))}
          </select>
        </div>
        <fieldset>
          <legend className={labelClass}>Tipo</legend>
          <div className="flex flex-wrap gap-2">
            {kinds.map((kind, index) => (
              <label
                key={kind.value}
                className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 has-checked:border-primary"
              >
                <input type="radio" name="kind" value={kind.value} defaultChecked={index === 0} className="h-5 w-5 accent-primary" />
                {kind.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="visitor-first-name" className={labelClass}>
            Nombre
          </label>
          <input id="visitor-first-name" name="firstName" required maxLength={60} autoComplete="off" className={fieldClass} />
        </div>
        <div>
          <label htmlFor="visitor-last-name" className={labelClass}>
            Apellido
          </label>
          <input id="visitor-last-name" name="lastName" required maxLength={60} autoComplete="off" className={fieldClass} />
        </div>
        <div>
          {/**
           * TODO: escanear con la cámara el QR de la cédula de identidad chilena para llenar el RUT, en el
           * TODO: navegador y sin servicios externos (BarcodeDetector o jsqr/zxing: gratis y el dato no sale
           * TODO: del celular). Formato verificado con una cédula real: un enlace del Registro Civil
           * TODO: https://portal.sidiv.registrocivil.cl/docstatus?RUN=<rut>&type=CEDULA&serial=<n° documento>&mrz=<…>
           * TODO: No trae el nombre: ese solo está en la MRZ del reverso (OCR, menos confiable), así que se sigue escribiendo.
           */}
          <label htmlFor="visitor-rut" className={labelClass}>
            RUT
          </label>
          <input
            id="visitor-rut"
            name="rut"
            required
            autoComplete="off"
            placeholder="12.345.678-5"
            aria-describedby="visitor-rut-help"
            className={fieldClass}
          />
          <p id="visitor-rut-help" className="mt-1 text-xs text-muted">
            Con o sin puntos; se revisa el dígito verificador.
          </p>
        </div>
        <div>
          <label htmlFor="visitor-phone" className={labelClass}>
            Teléfono <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input id="visitor-phone" name="phone" type="tel" autoComplete="off" className={fieldClass} />
        </div>
      </div>

      <fieldset>
        <legend className={labelClass}>Dónde deja el vehículo</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {parkingOptions.map((option) => (
            <label
              key={option.value}
              className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 has-checked:border-primary"
            >
              <input
                type="radio"
                name="parking"
                value={option.value}
                checked={parking === option.value}
                onChange={() => setParking(option.value)}
                className="h-5 w-5 accent-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {parking !== "none" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="visitor-plate" className={labelClass}>
              Patente
            </label>
            <input
              id="visitor-plate"
              name="plate"
              required
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="ABCD12"
              className={`${fieldClass} uppercase`}
            />
          </div>
          {parking === "visitor_spot" && (
            <div>
              <label htmlFor="visitor-spot" className={labelClass}>
                Estacionamiento que ocupa
              </label>
              <select id="visitor-spot" name="spotId" required defaultValue="" className={fieldClass}>
                <option value="" disabled>
                  Elige el estacionamiento
                </option>
                {spots.map((spot) => (
                  <option key={spot.value} value={spot.value}>
                    {spot.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </>
  );
}
