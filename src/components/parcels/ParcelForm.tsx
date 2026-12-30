"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import { matchRejected, parseParcel, type ParcelField, type ParcelFormFields } from "@/lib/parcels";
import type { ParcelCourier, PhotoRules } from "@/types/site";
import type { ActionResult } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { FormMessage } from "@/components/ui/FormMessage";
import { notify } from "@/components/ui/notify";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { ExpectedHints } from "./ExpectedHints";
import { LetterChoice } from "./LetterChoice";
import { optional } from "./optional-label";
import { ParcelDetailFields } from "./ParcelDetailFields";
import { ParcelConfirm, ParcelDone, type ParcelStatus } from "./ParcelSteps";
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
  const [status, setStatus] = useState<ParcelStatus>({ status: "idle" });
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

  if (step.name === "done")
    return (
      <ParcelDone
        headingRef={headingRef}
        unitLabel={unitLabel(step.unitId)}
        contacts={step.contacts}
        photoSrc={step.photoSrc}
        intercom={intercom}
        onAnother={(sameUnit) => restart(sameUnit ? step.unitId : undefined)}
      />
    );

  if (step.name === "confirm")
    return (
      <ParcelConfirm
        headingRef={headingRef}
        unitLabel={unitLabel(values.unitId)}
        values={values}
        person={person}
        notified={person ? [person] : people.filter((option) => option.unitId === values.unitId && option.holder)}
        couriers={couriers}
        rejected={rejected}
        intercom={intercom}
        status={status}
        onConfirm={save}
        onEdit={() => setStep({ name: "edit" })}
      />
    );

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

      <ExpectedHints hints={hints} values={values} onUse={update} />

      <ParcelDetailFields
        values={values}
        errors={errors}
        couriers={couriers}
        onChange={change}
        onUpdate={update}
        onValidate={validate}
      />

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
