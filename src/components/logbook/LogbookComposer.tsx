"use client";

import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import {
  logbookKindLabels,
  logbookKinds,
  MAX_LOGBOOK_ACTIVITY,
  logbookTimeHint,
  MAX_LOGBOOK_NOTES,
  parseLogbookEntry,
  type LogbookErrors,
  type LogbookField,
  type LogbookFields,
} from "@/lib/logbook";
import { takeLogbookDraft, type LogbookDraft } from "@/lib/logbook-draft";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import type { LogbookKind } from "@/types/content";
import type { LogbookRules } from "@/types/site";
import { buttonClass } from "@/components/ui/button-styles";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { FieldError, TextField } from "@/components/ui/FormField";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { TimeField } from "@/components/ui/TimeField";
import { FormMessage } from "@/components/ui/FormMessage";
import { notify } from "@/components/ui/notify";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { ActionResult } from "@/components/ui/action-result";
import type { LogbookFormState } from "./types";

type Props = {
  /** `reportIds`: los avisos de vecinos que quedan en esta novedad, para cerrarlos. */
  addAction: (
    fields: LogbookFields,
    photoCount: number,
    reportIds: string[],
  ) => Promise<LogbookFormState & { id?: string }>;
  /** Recibe `id`, `sortOrder`, `photo` y `thumb`. */
  uploadAction: (formData: FormData) => Promise<ActionResult>;
  phrases: { text: string; notes: string }[];
  units: { value: string; label: string }[];
  rules: LogbookRules;
  timeZone: string;
  locale: string;
};

type Status = { status: "idle" } | { status: "working" | "error"; message: string };

const empty: LogbookFields = { kind: "novelty", time: "", activity: "", notes: "", unitId: "" };
/** Una foto de la app como archivo, para adjuntarla de nuevo. */
async function photoFile(src: string) {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Foto: ${response.status}`);
  const blob = await response.blob();
  return new File([blob], "aviso", { type: blob.type });
}

const idleState = { status: "idle" } as const;

/**
 * * Anotar en el libro: lo que pasó en el turno (novedad) o lo que alguien reclamó (reclamo, con la vivienda si
 * * corresponde). Sin hora, queda con la de ahora. Las frases rápidas llenan la actividad con un toque.
 */
export function LogbookComposer({ addAction, uploadAction, phrases, units, rules, timeZone, locale }: Props) {
  const unitIds = new Set(units.map((unit) => unit.value));
  const check = (values: LogbookFields): LogbookErrors => {
    const parsed = parseLogbookEntry(values, new Date(), timeZone, (id) => unitIds.has(id));
    return parsed.ok ? {} : parsed.errors;
  };
  const { values, setValues, errors, setErrors, validate, change } = useValidatedFields<LogbookFields, LogbookField>(
    empty,
    check,
    idleState,
  );
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const working = status.status === "working";
  const [reportIds, setReportIds] = useState<string[]>([]);
  const complaint = values.kind === "complaint";

  const receiveDraft = useEffectEvent((draft: LogbookDraft) => {
    const { reportId } = draft;
    // * El mismo aviso traído dos veces (volvió atrás y tocó de nuevo) no se repite.
    if (reportId && reportIds.includes(reportId)) return;
    if (reportId) setReportIds([...reportIds, reportId]);
    setValues((current) => ({ ...current, notes: [current.notes, draft.text].filter(Boolean).join("\n") }));
    if (draft.photo)
      photoFile(draft.photo).then(
        (file) => setFiles((current) => [...current, file].slice(0, rules.maxPhotos)),
        () => notify.error("No se pudo traer la foto del aviso."),
      );
  });

  // * En un efecto: corre también al volver a esta página, que Next.js guarda oculta. No borra lo que ya había.
  useEffect(() => {
    const draft = takeLogbookDraft();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador y se lee una vez
    if (draft) receiveDraft(draft);
  }, []);

  function chooseKind(kind: LogbookKind) {
    setValues({ ...values, kind, unitId: kind === "complaint" ? values.unitId : "" });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = check(values);
    const first = Object.keys(found)[0];
    if (first) {
      setErrors(found);
      form.querySelector<HTMLElement>(`[data-focus-for="${first}"], [name="${first}"]:not([type="hidden"])`)?.focus();
      return;
    }
    try {
      // * Primero se comprimen: si una foto no sirve, no se anota nada todavía.
      const photos = [];
      for (const [index, file] of files.entries()) {
        setStatus({ status: "working", message: `Comprimiendo foto ${index + 1} de ${files.length}…` });
        photos.push(await compressPhoto(file, rules));
      }
      setStatus({ status: "working", message: "Anotando…" });
      const added = await addAction(values, photos.length, reportIds);
      if (added.status !== "success" || !added.id) {
        if (added.status === "error" && added.fieldErrors) setErrors(added.fieldErrors);
        setStatus({ status: "error", message: added.status === "error" ? added.message : "No se pudo anotar." });
        return;
      }
      for (const [index, photo] of photos.entries()) {
        setStatus({ status: "working", message: `Subiendo foto ${index + 1} de ${photos.length}…` });
        const upload = new FormData();
        upload.set("id", added.id);
        upload.set("sortOrder", String(index));
        appendPhoto(upload, photo);
        const sent = await uploadAction(upload);
        // * El registro ya quedó: una foto que falla no lo deshace, se avisa.
        if (sent.status === "error") notify.error(sent.message);
      }
      notify.success(added.message);
      setValues({ ...empty, kind: values.kind });
      setFiles([]);
      setReportIds([]);
      setStatus({ status: "idle" });
    } catch (error) {
      setStatus({
        status: "error",
        message: error instanceof Error && error.message ? error.message : "No se pudo anotar. Inténtalo de nuevo.",
      });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Anotar en el libro">
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">¿Qué anotas?</legend>
        <div className="grid grid-cols-2 gap-2">
          {logbookKinds.map((kind) => (
            <label
              key={kind}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-control p-3 text-sm font-semibold transition-colors hover:border-accent hover:bg-accent/15 has-checked:border-primary has-checked:bg-primary/12 has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="kind"
                value={kind}
                checked={values.kind === kind}
                onChange={() => chooseKind(kind)}
                disabled={working}
                className="sr-only"
              />
              {logbookKindLabels[kind]}
            </label>
          ))}
        </div>
      </fieldset>

      {!complaint && phrases.length > 0 && (
        <div role="group" aria-label="Frases rápidas" className="space-y-1.5">
          <p className="text-sm text-muted">Toca una frase rápida o escribe la tuya.</p>
          <div className="flex flex-wrap gap-2">
            {phrases.map((phrase) => (
              <button
                key={phrase.text}
                type="button"
                disabled={working}
                aria-pressed={values.activity === phrase.text}
                onClick={() => {
                  // * Una frase sin detalle no borra lo que ya se escribió en él.
                  setValues({ ...values, activity: phrase.text, notes: phrase.notes || values.notes });
                  setErrors({ ...errors, activity: undefined, notes: undefined });
                }}
                className={buttonClass("secondary", "sm")}
              >
                {phrase.text}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <TextField
          id="logbook-activity"
          name="activity"
          label="Actividad"
          placeholder={complaint ? "Ej: Ruidos molestos" : "Ej: Ronda perimetral sin novedades"}
          maxLength={MAX_LOGBOOK_ACTIVITY}
          autoComplete="off"
          value={values.activity}
          error={errors.activity}
          disabled={working}
          onChange={(event) => change("activity", event.target.value)}
          onBlur={() => validate("activity")}
        />
        <TimeField
          id="logbook-time"
          name="time"
          label="Hora"
          hint={(values.time && logbookTimeHint(values.time, new Date(), timeZone, locale)) || "Vacía: la de ahora."}
          value={values.time}
          error={errors.time}
          disabled={working}
          onValueChange={(value) => change("time", value)}
          onBlur={() => validate("time")}
        />
      </div>

      {complaint && (
        <ComboboxField
          id="logbook-unit"
          name="unitId"
          label="Vivienda (opcional)"
          hint="La del reclamo o la que reclama, si corresponde."
          placeholder="Escribe el número"
          options={units}
          value={values.unitId}
          error={errors.unitId}
          onValueChange={(value) => change("unitId", value)}
          clearLabel="Borrar la vivienda"
          emptyMessage="Ninguna vivienda con ese número"
        />
      )}

      <div>
        <RichTextEditor
          id="logbook-notes"
          name="notes"
          label={
            <>
              Detalle <span className="font-normal text-muted">(opcional)</span>
            </>
          }
          rows={3}
          maxLength={MAX_LOGBOOK_NOTES}
          emojis={false}
          value={values.notes}
          invalid={Boolean(errors.notes)}
          disabled={working}
          onChange={(value) => change("notes", value)}
          onBlur={() => validate("notes")}
        />
        {errors.notes && <FieldError id="logbook-notes-error">{errors.notes}</FieldError>}
      </div>

      <PhotoPicker
        files={files}
        onChange={setFiles}
        max={rules.maxPhotos}
        disabled={working}
        label="Agregar fotos (opcional)"
        onOverflow={() => notify.error(`Puedes subir hasta ${rules.maxPhotos} fotos.`)}
      />

      {reportIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>
            {reportIds.length === 1
              ? "Al anotarlo se cierra el aviso del residente."
              : `Al anotarlo se cierran los ${reportIds.length} avisos de residentes.`}
          </p>
          <button
            type="button"
            disabled={working}
            onClick={() => setReportIds([])}
            className={buttonClass("secondary", "sm")}
          >
            No cerrar
          </button>
        </div>
      )}
      <FormMessage state={status} />
      <button type="submit" disabled={working} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {working ? "Anotando…" : complaint ? "Anotar reclamo" : "Anotar novedad"}
      </button>
    </form>
  );
}
