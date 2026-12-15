import type { LogbookErrors } from "@/lib/logbook";

/** Resultado de anotar o corregir: con los errores de cada campo, si los hubo. */
export type LogbookFormState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: LogbookErrors };
