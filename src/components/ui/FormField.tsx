"use client";

import { ClearableInput } from "./ClearableInput";
import { useState } from "react";
import type {
  ChangeEvent,
  InputHTMLAttributes,
  InvalidEvent,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { MailIcon, SmartphoneIcon, WarningCircleFillIcon } from "./icons";
import { useRequiredField } from "./useRequiredField";
import { Select } from "./Select";

type FieldProps = {
  id: string;
  label: ReactNode;
  /** Mensaje de error: marca el campo en rojo y se lee junto a él (aria-describedby). */
  error?: string;
  /** Ayuda bajo el campo, ej: el formato esperado. */
  hint?: ReactNode;
  className?: string;
};

const base =
  "h-12 w-full rounded-xl border bg-background px-3 text-base transition focus-visible:outline-2 focus-visible:outline-offset-1";

/** Clases del control: borde y anillo rojos (token danger) si hay error. */
export function controlClass(error?: string): string {
  return `${base} ${error ? "border-danger ring-1 ring-danger focus-visible:outline-danger" : "border-control focus-visible:outline-primary"}`;
}

export function describedBy(id: string, error?: string, hint?: ReactNode) {
  return [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
}

/** Ayuda y error bajo un campo (para campos propios, ej: `ComboboxField`). */
export function FieldText({ id, error, hint }: Pick<FieldProps, "id" | "error" | "hint">) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </>
  );
}

/** Error bajo un campo, igual en toda la app: ícono y texto en rojo (token danger). */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1 flex items-start gap-1.5 text-sm font-medium text-danger">
      <WarningCircleFillIcon className="mt-px h-4.5 w-4.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export const labelClass = "mb-1 block text-sm font-semibold";

/** Tipos de campo de una línea donde se escribe texto: llevan la X para borrar. */
const CLEARABLE_TYPES = new Set(["text", "email", "tel", "url", "search", "password"]);

export type TextFieldProps = FieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
    /** Nombre accesible de la X, ej: "Borrar el RUT". */
    clearLabel?: string;
    /** Sin la X (ej: un campo de solo lectura que igual se puede escribir). */
    clearable?: boolean;
    ref?: Ref<HTMLInputElement>;
  };

/**
 * Lo que va al inicio de un teléfono o un correo, como guía: el ícono y, en un teléfono, "+56". El "+56" no
 * se escribe ni se guarda (los chilenos van "9 1234 5678"); si la persona escribe "+" (un número
 * extranjero con su código), se oculta.
 */
function leadingFor(type: string | undefined, value: string): { content: ReactNode; padding: string } | null {
  if (type === "tel") {
    const foreign = value.trim().startsWith("+");
    return {
      content: (
        <>
          <SmartphoneIcon className="h-5 w-5 shrink-0" />
          {!foreign && <span className="text-base text-foreground">+56</span>}
        </>
      ),
      padding: foreign ? "pl-10" : "pl-[4.75rem]",
    };
  }
  if (type === "email") return { content: <MailIcon className="h-5 w-5 shrink-0" />, padding: "pl-10" };
  return null;
}

/** Campo de texto con etiqueta, ayuda, error (borde rojo) y una X para borrarlo. */
export function TextField({
  id,
  label,
  error,
  hint,
  className,
  clearLabel,
  clearable = true,
  onInvalid,
  onChange,
  ...input
}: TextFieldProps) {
  const required = useRequiredField(error);
  // * Lo escrito, para saber si un teléfono es extranjero (controlado: `value`; si no, lo que se escribe).
  const [typed, setTyped] = useState(String(input.defaultValue ?? ""));
  const leading = leadingFor(input.type, input.value !== undefined ? String(input.value) : typed);
  const props = {
    id,
    "aria-invalid": required.error ? true : undefined,
    "aria-describedby": describedBy(id, required.error, hint),
    className: `${controlClass(required.error)} ${leading?.padding ?? ""}`,
    onInvalid: (event: InvalidEvent<HTMLInputElement>) => {
      required.onInvalid(event);
      onInvalid?.(event);
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      required.clear();
      onChange?.(event);
      setTyped(event.currentTarget.value);
    },
    ...input,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        {leading && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center gap-2 pl-3 text-muted"
          >
            {leading.content}
          </span>
        )}
        {clearable && CLEARABLE_TYPES.has(input.type ?? "text") ? (
          <ClearableInput {...props} clearLabel={clearLabel} />
        ) : (
          <input {...props} />
        )}
      </div>
      <FieldText id={id} error={required.error} hint={hint} />
    </div>
  );
}

/** Lista desplegable con etiqueta, ayuda y error (borde rojo). */
export function SelectField({
  id,
  label,
  error,
  hint,
  className,
  children,
  onInvalid,
  onChange,
  ...select
}: FieldProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">) {
  const required = useRequiredField(error);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <Select
        id={id}
        aria-invalid={required.error ? true : undefined}
        aria-describedby={describedBy(id, required.error, hint)}
        className={controlClass(required.error)}
        onInvalid={(event) => {
          required.onInvalid(event);
          onInvalid?.(event);
        }}
        onChange={(event) => {
          required.clear();
          onChange?.(event);
        }}
        {...select}
      >
        {children}
      </Select>
      <FieldText id={id} error={required.error} hint={hint} />
    </div>
  );
}

/**
 * Texto de varias líneas con etiqueta, ayuda y error (borde rojo); sin la X. Crece con lo que se escribe, desde `rows`
 * hasta 12 líneas; en un navegador sin `field-sizing` queda del alto de `rows`.
 */
export function TextareaField({
  id,
  label,
  error,
  hint,
  className,
  onInvalid,
  onChange,
  rows = 2,
  style,
  ...textarea
}: FieldProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & { ref?: Ref<HTMLTextAreaElement> }) {
  const required = useRequiredField(error);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={required.error ? true : undefined}
        aria-describedby={describedBy(id, required.error, hint)}
        className={`${controlClass(required.error)} field-sizing-content h-auto py-3 supports-[field-sizing:content]:max-h-[12lh]`}
        // * `field-sizing` no toma en cuenta `rows`: el alto mínimo son esas líneas, más el relleno y el borde.
        style={{ minHeight: `calc(${rows}lh + 1.5rem + 2px)`, ...style }}
        onInvalid={(event) => {
          required.onInvalid(event);
          onInvalid?.(event);
        }}
        onChange={(event) => {
          required.clear();
          onChange?.(event);
        }}
        {...textarea}
      />
      <FieldText id={id} error={required.error} hint={hint} />
    </div>
  );
}

type InlineFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className"> & {
  id: string;
  /** Clases del campo (la fila y el error las pone este componente). */
  inputClassName: string;
  clearLabel?: string;
  /** El botón que va a su lado, ej: "Crear" o "Comentar". */
  children: ReactNode;
};

/**
 * Campo de una línea con su botón al lado (ej: comentario, etiqueta nueva), con la X para borrar y el error
 * bajo la fila. La etiqueta la pone quien lo usa (a veces solo para el lector de pantalla).
 */
export function InlineField({
  id,
  inputClassName,
  clearLabel,
  children,
  onInvalid,
  onChange,
  ...input
}: InlineFieldProps) {
  const required = useRequiredField();
  return (
    <div>
      <div className="flex gap-2">
        <ClearableInput
          {...input}
          id={id}
          clearLabel={clearLabel}
          wrapperClassName="min-w-0 flex-1"
          aria-invalid={required.error ? true : undefined}
          aria-describedby={required.error ? `${id}-error` : undefined}
          className={`${inputClassName} ${required.error ? "border-danger ring-1 ring-danger" : ""}`}
          onInvalid={(event) => {
            required.onInvalid(event);
            onInvalid?.(event);
          }}
          onChange={(event) => {
            required.clear();
            onChange?.(event);
          }}
        />
        {children}
      </div>
      {required.error && <FieldError id={`${id}-error`}>{required.error}</FieldError>}
    </div>
  );
}
