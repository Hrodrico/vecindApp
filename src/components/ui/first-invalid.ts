/** Si `field` es el primer campo con error de su formulario: a ese va el foco al enviarlo incompleto. */
export function isFirstInvalid(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): boolean {
  // * No sirve buscar ":invalid" en el formulario: también calza con el <fieldset> que contiene el campo.
  const first = [...(field.form?.elements ?? [])].find(
    (element) => "validity" in element && !(element as HTMLInputElement).validity.valid,
  );
  return first === field;
}
