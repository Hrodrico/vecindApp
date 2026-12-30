"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import {
  courierLabel,
  matchRejected,
  MAX_PACKAGES,
  MAX_PARCEL_DESCRIPTION,
  OTHER_COURIER,
  OTHER_RECIPIENT,
  packagesLabel,
  parseParcel,
  type ParcelField,
  type ParcelFormFields,
} from "@/lib/parcels";
import type { ParcelCourier, PhotoRules } from "@/types/site";
import type { ActionResult } from "@/components/ui/action-result";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { CheckCircleIcon } from "@/components/ui/icons";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import { notify } from "@/components/ui/notify";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { noResidentsText } from "@/lib/intercom";
import { ContactButtons } from "./ContactButtons";
import { LetterChoice } from "./LetterChoice";
import { RecipientFields } from "./RecipientFields";
import type { ExpectedHint, Option, ParcelContact, ParcelPersonOption, RegisterResult } from "./types";

type Props = {
  units: Option[];
  people: ParcelPersonOption[];
  couriers: ParcelCourier[];
  /** Lo que los vecinos anunciaron: al elegir su casa se sugiere el destinatario. */
  expected: ExpectedHint[];
  photoRules: PhotoRules;
  /** El condominio usa citófono para avisar a quien no tiene celular. */
  intercom?: boolean;
  registerAction: (fields: ParcelFormFields) => Promise<RegisterResult>;
  /** Recibe `parcelId` y la foto ya comprimida. */
  uploadAction: (formData: FormData) => Promise<ActionResult>;
};

type Status = { status: "idle" } | { status: "error" | "working"; message: string };
type Step =
  { name: "edit" | "confirm" } | { name: "done"; unitId: string; photoSrc?: string; contacts: ParcelContact[] };

const noServerResult = { status: "idle" } as const;
const emptyParcel = (unitId = ""): ParcelFormFields => ({
  unitId,
  recipient: "",
  recipientName: "",
  packages: "1",
  courier: "",
  courierOther: "",
  description: "",
  fragile: "",
  refrigerated: "",
  letter: "",
});

const optional = (text: string) => (
  <>
    {text} <span className="font-normal text-muted">(opcional)</span>
  </>
);

/**
 * Registrar una encomienda, una por destinatario. Antes de guardar se confirma un resumen grande (casa y nombre): el
 * aviso le llega a una persona y equivocarse de casa cuesta una corrección. Al terminar ofrece avisar por WhatsApp y
 * registrar otra para la misma casa.
 */
export function ParcelForm({
  units,
  people,
  couriers,
  expected,
  photoRules,
  intercom = false,
  registerAction,
  uploadAction,
}: Props) {
  const [step, setStep] = useState<Step>({ name: "edit" });
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const context = { unitIds: units.map((unit) => unit.value), people, couriers };
  const { values, setValues, errors, setErrors, validate, change } = useValidatedFields<ParcelFormFields, ParcelField>(
    emptyParcel(),
    (next) => {
      const parsed = parseParcel(next, context);
      return parsed.ok ? {} : parsed.fieldErrors;
    },
    noServerResult,
  );
  const working = status.status === "working";

  // * Al cambiar de paso, el foco va a su título (quien usa lector de pantalla sabe dónde quedó).
  useEffect(() => {
    if (step.name !== "edit") headingRef.current?.focus();
  }, [step]);

  const unitLabel = (unitId: string) => units.find((unit) => unit.value === unitId)?.label ?? "";
  const person = people.find((option) => option.id === values.recipient && option.unitId === values.unitId);
  const letter = values.letter === "on";
  const hints = expected.filter((item) => item.unitId === values.unitId);
  // * Calza con una que su destinatario pidió no recibir: se advierte otra vez antes de guardar.
  const rejected = matchRejected(
    { unitId: values.unitId, courier: values.courier, courierOther: values.courierOther, letter },
    hints.filter((item) => item.personId === values.recipient),
  );

  function update(next: Partial<ParcelFormFields>) {
    const merged = { ...values, ...next };
    setValues(merged);
    // * Lo que estaba en rojo se revisa con el valor nuevo; lo demás espera a que se salga del campo.
    for (const name of Object.keys(next) as ParcelField[]) if (errors[name]) validate(name, merged);
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseParcel(values, context);
    if (parsed.ok) {
      setStatus({ status: "idle" });
      setStep({ name: "confirm" });
      return;
    }
    setErrors(parsed.fieldErrors);
    const first = Object.keys(parsed.fieldErrors)[0];
    event.currentTarget
      .querySelector<HTMLElement>(`[data-focus-for="${first}"], [name="${first}"]:not([type="hidden"])`)
      ?.focus();
  }

  async function save() {
    try {
      // * Primero la foto: si no sirve, no se registra ni se avisa nada todavía.
      const [file] = files;
      if (file) setStatus({ status: "working", message: "Comprimiendo la foto…" });
      const photo = file && (await compressPhoto(file, photoRules));
      setStatus({ status: "working", message: "Registrando…" });
      const saved = await registerAction(values);
      if (saved.status === "error") {
        if (saved.fieldErrors) {
          setErrors(saved.fieldErrors);
          setStep({ name: "edit" });
        }
        setStatus({ status: "error", message: saved.message });
        return;
      }
      let photoSrc: string | undefined;
      if (photo) {
        setStatus({ status: "working", message: "Subiendo la foto…" });
        const upload = new FormData();
        upload.set("parcelId", saved.id);
        appendPhoto(upload, photo);
        const uploaded = await uploadAction(upload);
        // * La encomienda ya quedó y se avisó: la foto es un complemento.
        if (uploaded.status === "error") notify.error(uploaded.message);
        else photoSrc = saved.photoSrc;
      }
      notify.success(saved.message);
      setStatus({ status: "idle" });
      setStep({ name: "done", unitId: values.unitId, photoSrc, contacts: saved.contacts });
      setValues(emptyParcel());
      setFiles([]);
    } catch (error) {
      setStatus({
        status: "error",
        message: error instanceof Error && error.message ? error.message : "No se pudo registrar. Inténtalo de nuevo.",
      });
    }
  }

  function restart(unitId?: string) {
    setValues(emptyParcel(unitId));
    setErrors({});
    setStep({ name: "edit" });
  }

  if (step.name === "done") {
    const label = unitLabel(step.unitId);
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircleIcon aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
          <div>
            <h3 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
              Registrada para {label}
            </h3>
            <p className="text-sm text-muted">
              {step.contacts.length
                ? `${step.contacts.map((contact) => contact.name).join(" y ")} ya tiene${step.contacts.length > 1 ? "n" : ""} el aviso en la app. Si quieres, avísale también por WhatsApp.`
                : `Nadie de la casa recibió el aviso en la app: ${noResidentsText(intercom)}.`}
            </p>
          </div>
        </div>
        {step.contacts.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <ContactButtons contacts={step.contacts} photoSrc={step.photoSrc} intercom={intercom} />
          </div>
        )}
        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row">
          <button type="button" onClick={() => restart(step.unitId)} className={buttonClass("secondary")}>
            Registrar otra para {label}
          </button>
          <button type="button" onClick={() => restart()} className={buttonClass("primary")}>
            Registrar para otra casa
          </button>
        </div>
      </div>
    );
  }

  if (step.name === "confirm") {
    const holders = people.filter((option) => option.unitId === values.unitId && option.holder);
    const notified = person ? [person] : holders;
    return (
      <div className="space-y-4">
        <h3 ref={headingRef} tabIndex={-1} className="font-semibold outline-none">
          Revisa antes de avisar
        </h3>
        <div className="space-y-1 rounded-2xl border-2 border-primary bg-background p-5">
          <p className="text-3xl font-bold tracking-tight">{unitLabel(values.unitId)}</p>
          <p className="text-xl font-semibold">{person?.name ?? values.recipientName}</p>
          <p>
            {packagesLabel(
              Number(values.packages),
              courierLabel(couriers, values.courier, values.courierOther.trim()),
              letter,
            )}
            {values.description.trim() && ` · ${values.description.trim()}`}
          </p>
          {!letter && (values.fragile || values.refrigerated) && (
            <p className="font-semibold">
              {[values.fragile && "Frágil", values.refrigerated && "Refrigerada"].filter(Boolean).join(" · ")}
            </p>
          )}
          <p className="pt-2 text-sm text-muted">
            {notified.length
              ? `El aviso le llega solo a ${notified.map((option) => option.name).join(" y ")}.`
              : `La casa no tiene titulares en la app: ${noResidentsText(intercom)}.`}
          </p>
        </div>
        {rejected && (
          <Alert severity="warning">
            <p className="font-semibold">{rejected.label}</p>
            <p className="mt-0.5">Si es esa, no la recibas. Regístrala solo si es otra.</p>
          </Alert>
        )}
        <FormMessage state={status} reserveSpace />
        <div className="flex flex-col gap-3 sm:flex-row">
          <button type="button" disabled={working} onClick={save} className={buttonClass("primary")}>
            {working ? "Registrando…" : "Confirmar y avisar"}
          </button>
          <button
            type="button"
            disabled={working}
            onClick={() => setStep({ name: "edit" })}
            className={buttonClass("secondary")}
          >
            Corregir
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={review} noValidate className="space-y-5">
      <LetterChoice
        legend="Qué llegó"
        name="letter"
        letter={letter}
        onChange={(next) => update({ letter: next ? "on" : "" })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <RecipientFields
          intercom={intercom}
          idPrefix="parcel"
          units={units}
          people={people}
          values={values}
          errors={errors}
          onChange={update}
          onValidate={(name, next) => validate(name, { ...values, ...next })}
        />
      </div>

      {hints.map((hint) => {
        if (hint.instruction === "reject")
          return (
            <Alert key={hint.id} severity="warning" role="status">
              <p className="font-semibold">{hint.label}</p>
              {hint.note && <p className="mt-0.5">{hint.note}</p>}
              <p className="mt-0.5">Si es esa, no la recibas y márcalo arriba, en Indicaciones de los vecinos.</p>
            </Alert>
          );
        const used =
          hint.personId === values.recipient &&
          hint.letter === letter &&
          (letter || (hint.courier === values.courier && (hint.courierOther ?? "") === values.courierOther));
        return (
          <Alert key={hint.id} severity="info" role="status">
            <p className="font-semibold">{hint.label}</p>
            {hint.note && <p className="mt-0.5">{hint.note}</p>}
            {used ? (
              <p className="mt-0.5">Coincide con esta encomienda.</p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  // * El botón desaparece: el foco va a la empresa, que es lo que sigue.
                  moveFocusIfLost(() => document.getElementById("parcel-courier"));
                  update({
                    recipient: hint.personId,
                    courier: hint.courier,
                    courierOther: hint.courierOther ?? "",
                    letter: hint.letter ? "on" : "",
                  });
                }}
                className={`${buttonClass("secondary", "sm")} mt-2`}
              >
                Es esta
              </button>
            )}
          </Alert>
        );
      })}

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="parcel-courier"
          name="courier"
          label="Empresa"
          value={values.courier}
          error={errors.courier}
          onChange={(event) => update({ courier: event.target.value, courierOther: "" })}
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
          id="parcel-packages"
          name="packages"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_PACKAGES}
          label={letter ? "Cartas" : "Paquetes"}
          hint={values.recipient === OTHER_RECIPIENT ? undefined : `${letter ? "Las" : "Los"} que vienen a ese nombre.`}
          value={values.packages}
          error={errors.packages}
          onChange={(event) => change("packages", event.target.value)}
          onBlur={() => validate("packages")}
        />
        {values.courier === OTHER_COURIER && (
          <TextField
            id="parcel-courier-other"
            name="courierOther"
            label="¿Qué empresa?"
            autoComplete="off"
            value={values.courierOther}
            error={errors.courierOther}
            onChange={(event) => change("courierOther", event.target.value)}
            onBlur={() => validate("courierOther")}
          />
        )}
        <TextField
          id="parcel-description"
          name="description"
          label={optional("Cómo es")}
          placeholder={letter ? "Ej: Sobre de un banco" : "Ej: Caja mediana"}
          autoComplete="off"
          maxLength={MAX_PARCEL_DESCRIPTION}
          className={values.courier === OTHER_COURIER ? undefined : "sm:col-span-2"}
          value={values.description}
          error={errors.description}
          onChange={(event) => change("description", event.target.value)}
        />
      </div>

      {!letter && (
        <div className="flex flex-wrap gap-x-6">
          {(
            [
              ["fragile", "Frágil"],
              ["refrigerated", "Refrigerada"],
            ] as const
          ).map(([name, label]) => (
            <label key={name} className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                name={name}
                checked={values[name] === "on"}
                onChange={(event) => change(name, event.target.checked ? "on" : "")}
                className="h-5 w-5 accent-primary"
              />
              {label}
            </label>
          ))}
        </div>
      )}

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">
          {optional(letter ? "Foto del sobre" : "Foto del paquete")}
        </legend>
        <PhotoPicker
          files={files}
          onChange={setFiles}
          max={1}
          label="Agregar foto"
          onOverflow={() => setStatus({ status: "error", message: "Basta con una foto." })}
        />
      </fieldset>

      <FormMessage state={status} reserveSpace />
      <button type="submit" className={`${buttonClass("primary")} w-full sm:w-auto`}>
        Revisar y avisar
      </button>
    </form>
  );
}
