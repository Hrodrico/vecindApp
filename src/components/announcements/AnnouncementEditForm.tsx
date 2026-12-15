"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  MAX_ANNOUNCEMENT_BODY,
  MAX_ANNOUNCEMENT_TITLE,
  parseAnnouncementEdit,
  type AnnouncementFields,
} from "@/lib/announcements";
import type { AnnouncementKind } from "@/types/content";
import { buttonClass } from "@/components/ui/button-styles";
import { DateField } from "@/components/ui/DateField";
import { FieldError, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { AnnouncementFormState } from "./types";
import { WhenFields } from "./WhenFields";

type Props = {
  id: string;
  kind: AnnouncementKind;
  initial: AnnouncementFields;
  /** Día actual en el condominio. */
  today: string;
  /** Recibe `id` y cada campo; si todo va bien, vuelve al aviso. */
  action: (state: AnnouncementFormState, formData: FormData) => Promise<AnnouncementFormState>;
  cancelHref: string;
};

/** Corrige un aviso publicado: texto, fecha y hasta cuándo se muestra. Las fotos y a quién le llegó no cambian. */
export function AnnouncementEditForm({ id, kind, initial, today, action, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const { values, errors, change, validate, submitTo } = useValidatedFields<
    AnnouncementFields,
    keyof AnnouncementFields
  >(
    initial,
    (next) => {
      const parsed = parseAnnouncementEdit(next, today, initial);
      return parsed.ok ? {} : parsed.errors;
    },
    state,
  );
  const earliest = (value: string) => (value && value < today ? value : today);

  return (
    <form onSubmit={submitTo(formAction, { id })} noValidate className="space-y-5">
      <TextField
        id="announcement-title"
        name="title"
        label="Título"
        required
        maxLength={MAX_ANNOUNCEMENT_TITLE}
        value={values.title}
        error={errors.title}
        onChange={(event) => change("title", event.target.value)}
        onBlur={() => validate("title")}
        clearLabel="Borrar el título"
      />
      <div>
        <RichTextEditor
          id="announcement-body"
          name="body"
          rows={6}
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
        <WhenFields
          values={values}
          errors={errors}
          onChange={change}
          onBlur={validate}
          min={earliest(initial.eventOn)}
        />
      )}
      <DateField
        id="announcement-visibleUntil"
        name="visibleUntil"
        label="Se muestra hasta"
        hint="Después queda en los anteriores."
        required
        min={earliest(initial.visibleUntil)}
        value={values.visibleUntil}
        error={errors.visibleUntil}
        onValueChange={(value) => change("visibleUntil", value)}
        onBlur={() => validate("visibleUntil")}
        className="sm:max-w-xs"
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
        <Link href={cancelHref} className={buttonClass("secondary")}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
