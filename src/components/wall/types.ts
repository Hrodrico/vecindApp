/** Resultado de un formulario del muro (publicar, comentar, etiquetas, próximo evento). */
export type FormState =
  { status: "idle" } | { status: "error"; message: string } | { status: "success"; message: string };
