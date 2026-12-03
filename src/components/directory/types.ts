import type { ReactNode } from "react";
import type { ActionResult, ResultAction } from "@/components/ui/action-result";

/** Resultado de una acción del directorio; con el error de cada campo en los formularios. */
export type DirectoryFormState =
  | Exclude<ActionResult, { status: "error" }>
  | { status: "error"; message: string; fieldErrors?: Partial<Record<string, string>> };

export type DirectoryAction = (state: DirectoryFormState, formData: FormData) => Promise<DirectoryFormState>;

/** Un campo de `DirectoryForm`. */
export type DirectoryField = {
  name: string;
  label: string;
  /** Valor inicial (vacío para crear). */
  value?: string;
  type?: "text" | "email" | "tel" | "url";
  /** Texto largo (información útil). */
  multiline?: boolean;
  optional?: boolean;
  hint?: ReactNode;
  placeholder?: string;
  maxLength?: number;
  /** Campo de RUT (`RutField`): solo números, puntos, guion y la K final, con una X para borrarlo. */
  rut?: boolean;
};

/** Acciones del editor: las de un botón (borrar, mover) usan `ResultAction`. */
export type DirectoryActions = {
  saveGroup: DirectoryAction;
  deleteGroup: ResultAction;
  saveContact: DirectoryAction;
  deleteContact: ResultAction;
  moveContact: ResultAction;
  saveLink: DirectoryAction;
  deleteLink: ResultAction;
  saveNote: DirectoryAction;
  deleteNote: ResultAction;
  saveBankAccount: DirectoryAction;
};
