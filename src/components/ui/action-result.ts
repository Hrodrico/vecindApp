/** Resultado de una Server Action con mensaje para la persona (único tipo; los de cada módulo son alias). */
export type ActionResult =
  { status: "idle" } | { status: "error"; message: string } | { status: "success"; message: string };

export type ResultAction = (state: ActionResult, formData: FormData) => Promise<ActionResult>;

export const idle: ActionResult = { status: "idle" };
