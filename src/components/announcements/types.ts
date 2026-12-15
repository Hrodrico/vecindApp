import type { AnnouncementErrors, TemplateErrors } from "@/lib/announcements";

/** Resultado de guardar un aviso: con los errores de cada campo, si los hubo. */
export type AnnouncementFormState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: AnnouncementErrors };

/** Resultado de guardar un aviso rápido. */
export type TemplateFormState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: TemplateErrors };
