"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  defaultPush,
  defaultVisibleUntil,
  documentSize,
  JUST_PUBLISHED,
  MAX_ANNOUNCEMENT_BODY,
  MAX_ANNOUNCEMENT_TITLE,
  parseAnnouncement,
  templateVisibleUntil,
  type AnnouncementErrors,
  type AnnouncementFields,
} from "@/lib/announcements";
import type { AnnouncementKind, AnnouncementTemplateInput } from "@/types/content";
import type { AnnouncementRules } from "@/types/site";
import { buttonClass } from "@/components/ui/button-styles";
import { FieldError, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { notify } from "@/components/ui/notify";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { AttachmentsField } from "./AttachmentsField";
import { AudienceFields, type Audience } from "./AudienceFields";
import { KindField, PhraseButtons, type AnnouncementPhrase } from "./KindAndPhraseFields";
import { useAttachedFile, type AttachedFile } from "./useAttachedFile";
import { publishAnnouncement, type PublishActions } from "./publish-announcement";
import { PushField } from "./PushField";
import { WhenFields } from "./WhenFields";

export type { AnnouncementDraft } from "./publish-announcement";
export type { AnnouncementPhrase } from "./KindAndPhraseFields";

type Option = { value: string; label: string };

type Props = PublishActions & {
  units: Option[];
  phrases: Record<AnnouncementKind, AnnouncementPhrase[]>;
  /** Aviso rápido elegido: el formulario parte con su tipo, su texto y hasta cuándo se ve. */
  template?: AnnouncementTemplateInput;
  /** Documento de la app que parte adjunto (ej: la ficha de un conserje). */
  attachment?: AttachedFile;
  /** Y una foto, para verla sin abrir el documento. */
  attachedPhoto?: AttachedFile;
  rules: AnnouncementRules;
  /** Día actual en el condominio. */
  today: string;
  /** Es de noche: avisar al celular puede despertar a la gente. */
  night: boolean;
  /** El condominio tiene encendidas las notificaciones del celular. */
  canPush: boolean;
  /** Al terminar se abre `${detailBase}/<id>`. */
  detailBase: string;
};

type Status = { status: "idle" } | { status: "error" | "working"; message: string };
const noServerResult = { status: "idle" } as const;

/** Trabajos y cortes casi siempre son de hoy; lo demás, sin fecha. */
const suggestedDay = (kind: AnnouncementKind, today: string) => (kind === "works" || kind === "service" ? today : "");

function initialFields(template: AnnouncementTemplateInput | undefined, today: string): AnnouncementFields {
  const eventOn = suggestedDay(template?.kind ?? "works", today);
  return {
    title: template?.title ?? "",
    body: template?.body ?? "",
    eventOn,
    fromTime: "",
    toTime: "",
    visibleUntil: template
      ? templateVisibleUntil(template.visibleDays, today, eventOn || undefined)
      : defaultVisibleUntil("works", today),
  };
}

/**
 * Publicar un aviso, pensado para la caseta: elegir qué es, tocar una frase lista, sacar una foto y publicar. Lo que
 * casi nunca cambia (a quién y hasta cuándo) va plegado y con su valor a la vista. Requiere JavaScript.
 */
export function AnnouncementComposer({
  units,
  phrases,
  template,
  attachment,
  attachedPhoto,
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
  const [kind, setKind] = useState<AnnouncementKind>(template?.kind ?? "works");
  const [audience, setAudience] = useState<Audience>("all");
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [unitError, setUnitError] = useState<string>();
  // * Lo que la persona no ha tocado sigue al tipo elegido (fecha, hasta cuándo, avisar al celular).
  // * Lo que trae un aviso rápido cuenta como elegido: cambiar el tipo no lo pisa.
  const [ownPush, setOwnPush] = useState<boolean | null>(template ? template.push : null);
  const [ownDay, setOwnDay] = useState(false);
  const [ownUntil, setOwnUntil] = useState(template !== undefined);
  const [phraseBody, setPhraseBody] = useState(template?.body ?? "");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [pdf, setPdf] = useState<File | null>(null);
  const [pdfError, setPdfError] = useState<string>();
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
  >(initialFields(template, today), check, noServerResult);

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
    setPdfError(undefined);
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

  function pickDocument(file: File) {
    setPdfError(undefined);
    if (file.size > rules.maxDocumentBytes)
      return setPdfError(
        `El PDF pesa ${documentSize(file.size)} y el máximo es ${documentSize(rules.maxDocumentBytes)}.`,
      );
    setPdf(file);
  }

  const { loading: attachingDocument } = useAttachedFile(attachment, "application/pdf", pickDocument, () =>
    setPdfError("No se pudo adjuntar la ficha. Descárgala desde su menú en Conserjes y agrégala aquí."),
  );
  const { loading: attachingPhoto } = useAttachedFile(
    attachedPhoto,
    "image/",
    (file) => setFiles((current) => [file, ...current].slice(0, rules.maxPhotos)),
    () => setStatus({ status: "error", message: "No se pudo adjuntar la foto. Puedes agregarla o publicar sin ella." }),
  );
  const attaching = attachingDocument || attachingPhoto;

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

    const result = await publishAnnouncement({
      draft: draftOf(values),
      files,
      // * Un documento que llegó después de cambiar el tipo no se envía: solo lo llevan los comunicados.
      pdf: kind === "notice" ? pdf : null,
      rules,
      actions: { startAction, uploadAction, documentAction, publishAction, discardAction },
      onStep: (message) => setStatus({ status: "working", message }),
    });
    if (!result.ok) {
      if (result.fieldErrors) setErrors(result.fieldErrors);
      setStatus({ status: "error", message: result.message });
      return;
    }
    notify.success(result.message);
    router.push(`${detailBase}/${result.id}?${JUST_PUBLISHED}=1`);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <KindField kind={kind} onChoose={chooseKind} />
      <PhraseButtons phrases={phrases[kind]} onApply={applyPhrase} disabled={working} />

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
          // * Con un archivo adjunto el texto llega escrito (ej: el de un reemplazo): se ve entero para revisarlo.
          rows={attachment ? 12 : 3}
          maxLength={MAX_ANNOUNCEMENT_BODY}
          emojis={false}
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

      <AttachmentsField
        kind={kind}
        files={files}
        onFilesChange={setFiles}
        pdf={pdf}
        onPickPdf={pickDocument}
        onRemovePdf={() => setPdf(null)}
        pdfError={pdfError}
        onOverflow={(message) => setStatus({ status: "error", message })}
        rules={rules}
        disabled={working}
      />
      {attaching && (
        <p role="status" className="text-sm text-muted">
          Adjuntando la ficha…
        </p>
      )}

      <AudienceFields
        units={units}
        open={optionsOpen}
        onOpenChange={setOptionsOpen}
        audience={audience}
        onAudienceChange={(next) => {
          setAudience(next);
          setUnitError(undefined);
        }}
        unitIds={unitIds}
        onUnitIdsChange={(next) => {
          // * Quitar una no resuelve el error de no haber elegido ninguna; agregar una, sí.
          if (next.length > unitIds.length) setUnitError(undefined);
          setUnitIds(next);
        }}
        unitError={unitError}
        visibleUntil={values.visibleUntil}
        onUntilChange={(value) => {
          setOwnUntil(true);
          change("visibleUntil", value);
        }}
        onUntilBlur={() => validate("visibleUntil")}
        untilError={errors.visibleUntil}
        today={today}
      />

      {canPush && <PushField checked={push} onChange={setOwnPush} night={night} />}

      <FormMessage state={status} reserveSpace />
      <button type="submit" disabled={working || attaching} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {working ? "Publicando…" : "Publicar aviso"}
      </button>
    </form>
  );
}
