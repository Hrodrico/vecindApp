"use client";

import { useActionState } from "react";
import { FieldError, TextField } from "@/components/ui/FormField";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { RutField } from "@/components/ui/RutField";
import { phoneInput } from "@/lib/contact";
import { FormMessage } from "@/components/ui/FormMessage";
import { useSavedCount } from "@/components/ui/useSavedCount";
import type { DirectoryAction, DirectoryField } from "./types";

type Props = {
  /** Server Action que recibe los campos y `hidden`. */
  action: DirectoryAction;
  /** Datos fijos, ej: `{ id }` del contacto que se edita. */
  hidden?: Record<string, string>;
  fields: DirectoryField[];
  submitLabel: string;
  /** Prefijo de los ids: varios formularios conviven en la página. */
  idPrefix: string;
};

/**
 * Formulario del directorio (grupo, contacto, enlace, información útil, cuenta bancaria). El servidor
 * valida con lib/directory.ts y devuelve el error de cada campo, que se marca en rojo.
 */
export function DirectoryForm({ action, hidden = {}, fields, submitLabel, idPrefix }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const saved = useSavedCount(state);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};

  return (
    <form action={formAction} noValidate className="space-y-4">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div key={saved} className="space-y-4">
        {fields.map((field) => {
          const id = `${idPrefix}-${field.name}`;
          const label = field.optional ? (
            <>
              {field.label} <span className="font-normal text-muted">(opcional)</span>
            </>
          ) : (
            field.label
          );
          if (field.multiline) {
            const error = errors[field.name];
            return (
              <div key={field.name}>
                {/* * Lo escribe la administración: con formato, pero sin emojis, como los avisos. */}
                <RichTextEditor
                  id={id}
                  name={field.name}
                  label={label}
                  rows={4}
                  defaultValue={field.value}
                  maxLength={field.maxLength}
                  invalid={Boolean(error)}
                  emojis={false}
                />
                {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
              </div>
            );
          }
          if (field.rut) {
            return (
              <RutField
                key={field.name}
                id={id}
                name={field.name}
                autoComplete="off"
                label={label}
                hint={field.hint}
                placeholder={field.placeholder}
                defaultValue={field.value}
                error={errors[field.name]}
              />
            );
          }
          return (
            <TextField
              key={field.name}
              id={id}
              name={field.name}
              type={field.type ?? "text"}
              inputMode={field.type === "tel" ? "tel" : field.type === "email" ? "email" : undefined}
              autoComplete="off"
              label={label}
              hint={field.hint}
              placeholder={field.placeholder}
              defaultValue={field.value}
              maxLength={field.maxLength}
              // * Un teléfono solo lleva números, espacios y un + al inicio (phoneInput).
              onChange={
                field.type === "tel"
                  ? (e) => {
                      e.currentTarget.value = phoneInput(e.currentTarget.value);
                    }
                  : undefined
              }
              error={errors[field.name]}
            />
          );
        })}
      </div>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}
