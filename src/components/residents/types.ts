import type { PersonFieldErrors } from "@/lib/residents";

/** Resultado de una acción de la mantención de vecinos; con errores por campo en los formularios de personas. */
export type ResidentFormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: PersonFieldErrors }
  | { status: "success"; message: string };

export type Option = { value: string; label: string };

export type ResidentAction = (state: ResidentFormState, formData: FormData) => Promise<ResidentFormState>;

/** Mensaje del último resultado (éxito o error), anunciado al lector de pantalla. */
export function hasMessage(state: ResidentFormState): state is Exclude<ResidentFormState, { status: "idle" }> {
  return state.status !== "idle";
}
