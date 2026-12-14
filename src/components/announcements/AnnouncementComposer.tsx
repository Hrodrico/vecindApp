"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  announcementKindLabels,
  announcementKinds,
  defaultPush,
  defaultVisibleUntil,
  documentSize,
  MAX_ANNOUNCEMENT_BODY,
  MAX_ANNOUNCEMENT_TITLE,
  parseAnnouncement,
  type AnnouncementErrors,
  type AnnouncementFields,
} from "@/lib/announcements";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import type { AnnouncementKind } from "@/types/content";
import type { AnnouncementRules } from "@/types/site";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { FieldError, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { ChevronDownIcon, CloseIcon, FileTextIcon } from "@/components/ui/icons";
import { notify } from "@/components/ui/notify";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { KindIcon } from "./KindIcon";
import type { AnnouncementFormState } from "./types";
import { WhenFields } from "./WhenFields";

type Option = { value: string; label: string };
/** Frase lista: un toque llena el título y el detalle, y después se ajusta. */
export type AnnouncementPhrase = { label: string; title: string; body: string };

export type AnnouncementDraft = AnnouncementFields & {
  kind: string;
  audience: string;
  unitIds: string[];
  push: boolean;
  photoCount: number;
};

type Props = {
  units: Option[];
  phrases: Record<AnnouncementKind, AnnouncementPhrase[]>;
  rules: AnnouncementRules;
  /** Día actual en el condominio. */
  today: string;
  /** Es de noche: avisar al celular puede despertar a la gente. */
  night: boolean;
  /** El condominio tiene encendidas las notificaciones del celular. */
  canPush: boolean;
  /** Paso 1: valida y crea el borrador; devuelve su id. */
  startAction: (draft: AnnouncementDraft) => Promise<AnnouncementFormState & { id?: string }>;
  /** Paso 2, por cada foto ya comprimida: recibe `id`, `sortOrder` y `photo`. */
  uploadAction: (formData: FormData) => Promise<AnnouncementFormState>;
  /** Paso 3, si hay documento: recibe `id` y `document`. */
  documentAction: (formData: FormData) => Promise<AnnouncementFormState>;
  /** Paso 4: lo publica y avisa a quienes les llega. */
  publishAction: (id: string) => Promise<AnnouncementFormState>;
  /** Si algo falla, descarta el borrador. */
  discardAction: (id: string) => Promise<void>;
  /** Al terminar se abre `${detailBase}/<id>`. */
  detailBase: string;
};

type Status = { status: "idle" } | { status: "error" | "working"; message: string };
const noServerResult = { status: "idle" } as const;

/** Trabajos y cortes casi siempre son de hoy; lo demás, sin fecha. */
const suggestedDay = (kind: AnnouncementKind, today: string) => (kind === "works" || kind === "service" ? today : "");

/**
 * Publicar un aviso, pensado para la caseta: elegir qué es, tocar una frase lista, sacar una foto y publicar. Lo que
 * casi nunca cambia (a quién y hasta cuándo) va plegado y con su valor a la vista. Requiere JavaScript.
 */
export function AnnouncementComposer({
  units,
  phrases,
  rules,
  today,
  night,
  canPush,
  startAction,
  uploadAction,
  documentAction,
  publishAction,
  discardAction,
  detailBase,
}: Props) {
  const router = useRouter();
  const [kind, setKind] = useState<AnnouncementKind>("works");
  const [audience, setAudience] = useState<"all" | "units">("all");
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [unitError, setUnitError] = useState<string>();
  // * Lo que la persona no ha tocado sigue al tipo elegido (fecha, hasta cuándo, avisar al celular).
  const [ownPush, setOwnPush] = useState<boolean | null>(null);
  const [ownDay, setOwnDay] = useState(false);
  const [ownUntil, setOwnUntil] = useState(false);
  const [phraseBody, setPhraseBody] = useState("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [pdf, setPdf] = useState<File | null>(null);
  const [documentError, setDocumentError] = useState<string>();
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const working = status.status === "working";
  const push = canPush && (ownPush ?? defaultPush(kind));

  const isUnit = (id: string) => units.some((unit) => unit.value === id);
  const draftOf = (fields: AnnouncementFields) => ({ ...fields, kind, audience, unitIds, push });
  const check = (fields: AnnouncementFields): AnnouncementErrors => {
    const parsed = parseAnnouncement(draftOf(fields), today, isUnit);
    return parsed.ok ? {} : parsed.errors;
  };
  const { values, setValues, errors, setErrors, validate, change } = useValidatedFields<
    AnnouncementFields,
    keyof AnnouncementFields
  >(
    {
      title: "",
      body: "",
      eventOn: suggestedDay("works", today),
      fromTime: "",
      toTime: "",
      visibleUntil: defaultVisibleUntil("works", today),
    },
    check,
    noServerResult,
  );

  function chooseKind(next: AnnouncementKind) {
    setKind(next);
    const hasWhen = next !== "lost_found";
    const eventOn = !hasWhen ? "" : ownDay ? values.eventOn : suggestedDay(next, today);
    setValues({
      ...values,
      eventOn,
      ...(!hasWhen && { fromTime: "", toTime: "" }),
      visibleUntil: ownUntil ? values.visibleUntil : defaultVisibleUntil(next, today, eventOn),
    });
    setErrors({});
    // * El documento es de los comunicados: no se envía uno que ya no se ve.
    if (next !== "notice") setPdf(null);
  }

  function applyPhrase(phrase: AnnouncementPhrase) {
    // * No pisa un detalle escrito a mano, solo el de otra frase.
    const body = values.body.trim() === "" || values.body === phraseBody ? phrase.body : values.body;
    setPhraseBody(phrase.body);
    setValues({ ...values, title: phrase.title, body });
    setErrors({ ...errors, title: undefined, body: undefined });
  }

  function changeWhen(field: "eventOn" | "fromTime" | "toTime", value: string) {
    if (field !== "eventOn") return change(field, value);
    setOwnDay(true);
    setValues({
      ...values,
      eventOn: value,
      ...(!ownUntil && { visibleUntil: defaultVisibleUntil(kind, today, value || undefined) }),
    });
    setErrors({ ...errors, eventOn: undefined, visibleUntil: undefined });
  }

  function pickDocument(file: File | undefined) {
    setDocumentError(undefined);
    if (!file) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return setDocumentError("Elige un archivo PDF.");
    if (file.size > rules.maxDocumentBytes)
      return setDocumentError(
        `El PDF pesa ${documentSize(file.size)} y el máximo es ${documentSize(rules.maxDocumentBytes)}.`,
      );
    setPdf(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = check(values);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setUnitError(found.unitIds);
      if (found.visibleUntil || found.unitIds) setOptionsOpen(true);
      const first = Object.keys(found)[0];
      // * Tras abrir "Más opciones", que si no el campo aún está oculto y no toma el foco.
      requestAnimationFrame(() =>
        form.querySelector<HTMLElement>(first === "unitIds" ? "#announcement-unit" : `[name="${first}"]`)?.focus(),
      );
      return;
    }

    let id: string | undefined;
    try {
      // * Primero se comprimen todas: si una foto no sirve, no se crea nada.
      const photos = [];
      for (const [index, file] of files.entries()) {
        setStatus({ status: "working", message: `Comprimiendo foto ${index + 1} de ${files.length}…` });
        photos.push(await compressPhoto(file, rules));
      }
      setStatus({ status: "working", message: "Guardando…" });
      const started = await startAction({ ...draftOf(values), photoCount: files.length });
      if (started.status !== "success" || !started.id) {
        if (started.status === "error" && started.fieldErrors) setErrors(started.fieldErrors);
        setStatus({ status: "error", message: started.status === "error" ? started.message : "No se pudo publicar." });
        return;
      }
      id = started.id;
      const send = async (action: (data: FormData) => Promise<AnnouncementFormState>, data: FormData) => {
        const sent = await action(data);
        if (sent.status === "error") throw new Error(sent.message);
      };
      for (const [index, photo] of photos.entries()) {
        setStatus({ status: "working", message: `Subiendo foto ${index + 1} de ${photos.length}…` });
        const upload = new FormData();
        upload.set("id", id);
        upload.set("sortOrder", String(index));
        appendPhoto(upload, photo);
        await send(uploadAction, upload);
      }
      if (pdf) {
        setStatus({ status: "working", message: "Subiendo el documento…" });
        const upload = new FormData();
        upload.set("id", id);
        upload.set("document", pdf);
        await send(documentAction, upload);
      }
      setStatus({ status: "working", message: "Publicando…" });
      const published = await publishAction(id);
      if (published.status !== "success")
        throw new Error(published.status === "error" ? published.message : "No se pudo publicar.");
      notify.success(published.message);
      router.push(`${detailBase}/${id}`);
    } catch (error) {
      if (id) await discardAction(id).catch(() => undefined);
      setStatus({
        status: "error",
        message: error instanceof Error && error.message ? error.message : "No se pudo publicar. Inténtalo de nuevo.",
      });
    }
  }

  const audienceText =
    audience === "all"
      ? "Para todo el condominio"
      : unitIds.length === 1
        ? "Para 1 vivienda"
        : `Para ${unitIds.length} viviendas`;
  const untilText =
    values.visibleUntil === today
      ? "se muestra solo hoy"
      : values.visibleUntil
        ? `se muestra hasta el ${values.visibleUntil.split("-").reverse().join("/")}`
        : "falta hasta cuándo se muestra";

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">¿Qué quieres avisar?</legend>
        <div className="grid grid-cols-2 gap-2">
          {announcementKinds.map((option) => (
            <label
              key={option}
              className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-border p-3 text-sm leading-tight font-semibold transition-colors hover:border-accent hover:bg-accent/15 has-checked:border-primary has-checked:bg-primary/12 has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="kind"
                value={option}
                checked={kind === option}
                onChange={() => chooseKind(option)}
                className="sr-only"
              />
              <KindIcon kind={option} className="h-5 w-5 shrink-0 text-primary" />
              {announcementKindLabels[option]}
            </label>
          ))}
        </div>
      </fieldset>

      {phrases[kind].length > 0 && (
        <div role="group" aria-label="Frases listas" className="space-y-1.5">
          <p className="text-sm text-muted">Toca una frase lista y ajústala, o escribe la tuya.</p>
          <div className="flex flex-wrap gap-2">
            {phrases[kind].map((phrase) => (
              <button
                key={phrase.label}
                type="button"
                onClick={() => applyPhrase(phrase)}
                disabled={working}
                className={buttonClass("secondary", "sm")}
              >
                {phrase.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <TextField
        id="announcement-title"
        name="title"
        label="Título"
        required
        maxLength={MAX_ANNOUNCEMENT_TITLE}
        value={values.title}
        error={errors.title}
        onChange={(event) => change("title", event.target.value)}
        onBlur={() => values.title && validate("title")}
        clearLabel="Borrar el título"
      />
      <div>
        <RichTextEditor
          id="announcement-body"
          name="body"
          rows={3}
          maxLength={MAX_ANNOUNCEMENT_BODY}
          value={values.body}
          onChange={(value) => change("body", value)}
          invalid={Boolean(errors.body)}
          label={
            <>
              Detalle <span className="font-normal text-muted">(opcional)</span>
            </>
          }
        />
        {errors.body && <FieldError>{errors.body}</FieldError>}
      </div>

      {kind !== "lost_found" && (
        <WhenFields values={values} errors={errors} onChange={changeWhen} onBlur={validate} min={today} />
      )}

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">
          Fotos{" "}
          <span className="font-normal text-muted">
            (opcional; {files.length} de {rules.maxPhotos})
          </span>
        </legend>
        {kind === "lost_found" && (
          <Alert severity="warning">
            <span className="font-semibold">¿Es un documento, tarjeta o pase escolar?</span> Tapa el nombre completo, el
            RUT y la cara antes de sacar la foto: la verá todo el condominio.
          </Alert>
        )}
        <PhotoPicker
          files={files}
          onChange={setFiles}
          max={rules.maxPhotos}
          onOverflow={() => setStatus({ status: "error", message: `Puedes subir hasta ${rules.maxPhotos} fotos.` })}
          disabled={working}
        />
      </fieldset>

      {kind === "notice" && (
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">
            Documento <span className="font-normal text-muted">(opcional; un PDF)</span>
          </legend>
          {pdf ? (
            <p className="flex min-h-14 items-center gap-3 rounded-2xl border border-border pr-1.5 pl-4 text-sm">
              <FileTextIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-semibold">{pdf.name}</span>
              <span className="shrink-0 text-muted">{documentSize(pdf.size)}</span>
              <button
                type="button"
                onClick={() => setPdf(null)}
                disabled={working}
                aria-label="Quitar el documento"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </p>
          ) : (
            <label className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border px-4 text-sm font-semibold transition-colors duration-200 hover:border-accent hover:bg-accent/15 has-focus-visible:outline-2 has-focus-visible:outline-primary">
              <FileTextIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
              Agregar un PDF
              <input
                type="file"
                accept="application/pdf"
                disabled={working}
                onChange={(event) => {
                  pickDocument(event.target.files?.[0]);
                  event.target.value = "";
                }}
                className="sr-only"
              />
            </label>
          )}
          {documentError && <FieldError>{documentError}</FieldError>}
        </fieldset>
      )}

      <details
        open={optionsOpen}
        onToggle={(event) => setOptionsOpen(event.currentTarget.open)}
        className="group/options rounded-2xl border border-border"
      >
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-2 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-sm font-semibold">A quién y hasta cuándo</span>
            <span className="block text-sm text-muted">
              {audienceText} · {untilText}
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className="h-5 w-5 shrink-0 transition-transform duration-200 group-open/options:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="space-y-4 px-4 pb-4">
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">¿A quién le llega?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["all", "A todo el condominio"],
                  ["units", "Solo a algunas viviendas"],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold has-checked:border-primary has-checked:bg-primary/12"
                >
                  <input
                    type="radio"
                    name="audience"
                    value={value}
                    checked={audience === value}
                    onChange={() => {
                      setAudience(value);
                      setUnitError(undefined);
                    }}
                    className="h-4 w-4 accent-primary"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {audience === "units" && (
            <div className="space-y-2">
              <ComboboxField
                // * Se vacía tras cada vivienda agregada, para escribir la siguiente de inmediato.
                key={unitIds.length}
                id="announcement-unit"
                name="unit"
                label="Agregar una vivienda"
                options={units.filter((unit) => !unitIds.includes(unit.value))}
                value=""
                onValueChange={(value) => {
                  if (!value) return;
                  setUnitIds([...unitIds, value]);
                  setUnitError(undefined);
                }}
                error={unitError}
                hint="Las demás no lo ven ni reciben nada."
                placeholder="Escribe el número, ej: 14"
                clearLabel="Borrar la vivienda"
                emptyMessage="Ninguna vivienda con ese número"
              />
              {unitIds.length > 0 && (
                <ul aria-label="Viviendas elegidas" className="flex flex-wrap gap-2">
                  {unitIds.map((id) => {
                    const label = units.find((unit) => unit.value === id)?.label ?? id;
                    return (
                      <li
                        key={id}
                        className="flex min-h-11 items-center rounded-full border border-border pl-4 text-sm font-semibold"
                      >
                        {label}
                        <button
                          type="button"
                          onClick={() => setUnitIds(unitIds.filter((unitId) => unitId !== id))}
                          aria-label={`Quitar ${label}`}
                          className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground"
                        >
                          <CloseIcon className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
          <TextField
            id="announcement-visibleUntil"
            name="visibleUntil"
            type="date"
            label="Se muestra hasta"
            hint="Después sale del inicio y queda en los anteriores."
            required
            min={today}
            value={values.visibleUntil}
            error={errors.visibleUntil}
            onChange={(event) => {
              setOwnUntil(true);
              change("visibleUntil", event.target.value);
            }}
            onBlur={() => validate("visibleUntil")}
            className="sm:max-w-xs"
          />
        </div>
      </details>

      {canPush && (
        <div className="space-y-2">
          <label className="flex min-h-11 w-fit cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="push"
              checked={push}
              onChange={(event) => setOwnPush(event.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            />
            <span>
              <span className="font-semibold">Avisar también al celular</span>
              <span className="block text-muted">
                Para lo que no puede esperar. A la campana de la app llega siempre.
              </span>
            </span>
          </label>
          {push && night && (
            <Alert severity="warning">
              <span className="font-semibold">Es de noche:</span> el aviso puede despertar a la gente. Si puede esperar,
              desmarca la casilla.
            </Alert>
          )}
        </div>
      )}

      <FormMessage state={status} reserveSpace />
      <button type="submit" disabled={working} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {working ? "Publicando…" : "Publicar aviso"}
      </button>
    </form>
  );
}
