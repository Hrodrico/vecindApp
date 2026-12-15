"use client";

import { useActionState } from "react";
import {
  announcementKindLabels,
  announcementKinds,
  MAX_ANNOUNCEMENT_BODY,
  MAX_ANNOUNCEMENT_TITLE,
  parseAnnouncementTemplate,
  templateDayOptions,
  templateDaysLabel,
  type TemplateErrors,
} from "@/lib/announcements";
import type { AnnouncementTemplateInput } from "@/types/content";
import { buttonClass } from "@/components/ui/button-styles";
import { FieldError, SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { TemplateFormState } from "./types";

type Fields = { kind: string; title: string; body: string; visibleDays: string; push: string };
type Field = keyof TemplateErrors;

type Props = {
  action: (state: TemplateFormState, formData: FormData) => Promise<TemplateFormState>;
  /** Al corregir uno: su id y lo que tiene. */
  id?: string;
  initial?: AnnouncementTemplateInput;
  /** El condominio tiene encendidas las notificaciones del celular. */
  canPush: boolean;
  submitLabel: string;
};

const toFields = (template?: AnnouncementTemplateInput): Fields => ({
  kind: template?.kind ?? "service",
  title: template?.title ?? "",
  body: template?.body ?? "",
  visibleDays: String(template?.visibleDays ?? 0),
  push: template?.push ? "on" : "",
});

const check = (values: Fields): Partial<Record<Field, string>> => {
  const parsed = parseAnnouncementTemplate({ ...values, push: values.push === "on" });
  return parsed.ok ? {} : parsed.errors;
};

/** Lo que se publica una y otra vez: qué es, el texto y hasta cuándo se ve. La fecha y las fotos, al publicarlo. */
export function TemplateForm({ action, id, initial, canPush, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const { values, setValues, errors, validate, change, submitTo } = useValidatedFields<Fields, Field>(
    toFields(initial),
    check,
    state,
  );
  const fieldId = (field: string) => `template-${id ?? "new"}-${field}`;

  return (
    <form onSubmit={submitTo(formAction, id ? { id } : {})} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id={fieldId("kind")}
          name="kind"
          label="Tipo"
          value={values.kind}
          error={errors.kind}
          onChange={(event) => change("kind", event.target.value)}
        >
          {announcementKinds.map((kind) => (
            <option key={kind} value={kind}>
              {announcementKindLabels[kind]}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={fieldId("visibleDays")}
          name="visibleDays"
          label="Se ve"
          hint="Si nadie lo cierra antes con “Ya terminó”."
          value={values.visibleDays}
          error={errors.visibleDays}
          onChange={(event) => change("visibleDays", event.target.value)}
        >
          {templateDayOptions.map((days) => (
            <option key={days} value={days}>
              {templateDaysLabel(days)}
            </option>
          ))}
        </SelectField>
      </div>
      <TextField
        id={fieldId("title")}
        name="title"
        label="Título"
        hint="Es el nombre del botón: que se entienda de un vistazo."
        placeholder="Ej: Sala de basura cerrada"
        maxLength={MAX_ANNOUNCEMENT_TITLE}
        autoComplete="off"
        value={values.title}
        error={errors.title}
        onChange={(event) => change("title", event.target.value)}
        onBlur={() => validate("title")}
      />
      <div>
        <RichTextEditor
          id={fieldId("body")}
          name="body"
          label={
            <>
              Detalle <span className="font-normal text-muted">(opcional)</span>
            </>
          }
          rows={3}
          maxLength={MAX_ANNOUNCEMENT_BODY}
          emojis={false}
          value={values.body}
          invalid={Boolean(errors.body)}
          onChange={(value) => change("body", value)}
          onBlur={() => validate("body")}
        />
        {errors.body && <FieldError id={`${fieldId("body")}-error`}>{errors.body}</FieldError>}
      </div>
      {canPush && (
        <label className="flex min-h-11 w-fit cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="push"
            checked={values.push === "on"}
            onChange={(event) => setValues({ ...values, push: event.target.checked ? "on" : "" })}
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
          />
          <span>
            <span className="font-semibold">Avisar también al celular</span>
            <span className="block text-muted">Parte marcado al publicarlo; se puede cambiar en ese momento.</span>
          </span>
        </label>
      )}
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}
