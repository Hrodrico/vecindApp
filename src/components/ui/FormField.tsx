import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes } from "react";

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
  return `${base} ${error ? "border-danger ring-1 ring-danger focus-visible:outline-danger" : "border-border focus-visible:outline-primary"}`;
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
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </>
  );
}

export const labelClass = "mb-1 block text-sm font-semibold";

export type TextFieldProps = FieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
    /**
     * Botón dentro del campo, a la derecha (ej: la X para borrar de `RutField`). Con `null` se reserva el
     * espacio sin mostrar nada: el campo no cambia de estructura (ni pierde el foco) al aparecer el botón.
     */
    trailing?: ReactNode;
    ref?: Ref<HTMLInputElement>;
  };

/** Campo de texto con etiqueta, ayuda y error (borde rojo). */
export function TextField({ id, label, error, hint, className, trailing, ...input }: TextFieldProps) {
  const hasTrailing = trailing !== undefined;
  const control = (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, hint)}
      className={hasTrailing ? `${controlClass(error)} pr-12` : controlClass(error)}
      {...input}
    />
  );
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {hasTrailing ? (
        <div className="relative">
          {control}
          {trailing && <div className="absolute inset-y-0 right-0 flex items-center pr-1">{trailing}</div>}
        </div>
      ) : (
        control
      )}
      <FieldText id={id} error={error} hint={hint} />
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
  ...select
}: FieldProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">) {
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={controlClass(error)}
        {...select}
      >
        {children}
      </select>
      <FieldText id={id} error={error} hint={hint} />
    </div>
  );
}
