import type { ConciergeFieldErrors } from "@/lib/concierges";

/** Resultado de una acción de conserjes; con errores por campo en sus formularios. */
export type ConciergeFormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: ConciergeFieldErrors }
  | { status: "success"; message: string };

export type ConciergeAction = (state: ConciergeFormState, formData: FormData) => Promise<ConciergeFormState>;
