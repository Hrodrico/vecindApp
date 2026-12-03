"use client";

import { startTransition, useState, type FormEvent } from "react";

type Errors<K extends string> = Partial<Record<K, string>>;

/** Lo que devuelve la Server Action del formulario: los errores por campo, si los hubo. */
type ActionState<K extends string> = { status: string; fieldErrors?: Errors<K> };

/**
 * Estado de un formulario que se valida campo a campo con el mismo esquema que el servidor (zod):
 * al salir de un campo se marca en rojo; si ya estaba en rojo, se revisa al escribir; al enviar se
 * valida todo y el foco va al primer campo con error. Los errores del servidor se muestran igual.
 *
 * @param check devuelve los errores de todos los campos (vacío si todo está bien).
 * @param state último resultado de la Server Action (`useActionState`); un éxito limpia el formulario.
 * ! Debe ser estable (el estado de `useActionState` o una constante): un objeto nuevo en cada render
 * ! se toma como un resultado nuevo y el componente se vuelve a pintar sin fin.
 */
export function useValidatedFields<F extends Record<K, string>, K extends Extract<keyof F, string>>(
  initial: F,
  check: (values: F) => Errors<K>,
  state: ActionState<K>,
  options: { onSuccess?: () => void } = {},
) {
  const [values, setValues] = useState<F>(initial);
  const [errors, setErrors] = useState<Errors<K>>({});
  const [seen, setSeen] = useState(state);

  // * Nuevo resultado del servidor: sus errores por campo o, si se guardó, el formulario vacío.
  if (state !== seen) {
    setSeen(state);
    if (state.status === "error" && state.fieldErrors) setErrors(state.fieldErrors);
    if (state.status === "success") {
      setValues(initial);
      setErrors({});
      options.onSuccess?.();
    }
  }

  /** Valida un campo (al salir de él, o al escribir si ya estaba en rojo). */
  const validate = (field: K, next: F = values) =>
    setErrors((current) => ({ ...current, [field]: check(next)[field] }));

  const change = (field: K, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    if (errors[field]) validate(field, next);
  };

  /**
   * Para `onSubmit`: si todo es válido envía los valores (y `extra`, ej: el id de lo que se edita) a
   * `formAction`, en una transición, sin el reinicio automático del formulario de React 19; si no,
   * marca los errores y enfoca el primero.
   */
  const submitTo =
    (formAction: (formData: FormData) => void, extra: Record<string, string> = {}) =>
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const found = check(values);
      const first = Object.keys(found).find((field) => found[field as K]);
      if (first) {
        setErrors(found);
        // * `data-focus-for`: el campo visible de uno cuyo valor va en un input oculto (ej: `ComboboxField`).
        event.currentTarget
          .querySelector<HTMLElement>(`[data-focus-for="${first}"], [name="${first}"]:not([type="hidden"])`)
          ?.focus();
        return;
      }
      const formData = new FormData();
      for (const [key, value] of Object.entries({ ...extra, ...values })) formData.set(key, value as string);
      startTransition(() => formAction(formData));
    };

  return { values, setValues, errors, setErrors, validate, change, submitTo };
}
