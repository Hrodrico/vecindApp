"use client";

import { useActionState } from "react";
import { MAX_LOGBOOK_ACTIVITY, MAX_LOGBOOK_NOTES, parseLogbookCorrection, type LogbookErrors } from "@/lib/logbook";
import type { LogbookKind } from "@/types/content";
import { buttonClass } from "@/components/ui/button-styles";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { FieldError, TextField } from "@/components/ui/FormField";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { FormMessage } from "@/components/ui/FormMessage";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { LogbookFormState } from "./types";

type Fields = { activity: string; notes: string; unitId: string };
type Field = keyof Fields;

type Props = {
  action: (state: LogbookFormState, formData: FormData) => Promise<LogbookFormState>;
  id: string;
  kind: LogbookKind;
  initial: Fields;
  units: { value: string; label: string }[];
};

/** Corregir lo anotado (quien lo escribió, en su turno). Lo que decía queda a la vista como "Antes decía". */
export function LogbookCorrectForm({ action, id, kind, initial, units }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const unitIds = new Set(units.map((unit) => unit.value));
  const check = (values: Fields): LogbookErrors => {
    const parsed = parseLogbookCorrection(values, kind, (unitId) => unitIds.has(unitId));
    return parsed.ok ? {} : parsed.errors;
  };
  const { values, errors, validate, change, submitTo } = useValidatedFields<Fields, Field>(initial, check, state);

  return (
    <form onSubmit={submitTo(formAction, { id })} noValidate className="space-y-4">
      <TextField
        id={`correct-${id}-activity`}
        name="activity"
        label="Actividad"
        maxLength={MAX_LOGBOOK_ACTIVITY}
        autoComplete="off"
        value={values.activity}
        error={errors.activity}
        onChange={(event) => change("activity", event.target.value)}
        onBlur={() => validate("activity")}
      />
      {kind === "complaint" && (
        <ComboboxField
          id={`correct-${id}-unit`}
          name="unitId"
          label="Vivienda (opcional)"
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
          id={`correct-${id}-notes`}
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
          onChange={(value) => change("notes", value)}
          onBlur={() => validate("notes")}
        />
        {errors.notes && <FieldError id={`correct-${id}-notes-error`}>{errors.notes}</FieldError>}
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : "Guardar corrección"}
      </button>
    </form>
  );
}
