"use client";

import { useState, type FormEvent } from "react";
import { REQUIRED_MESSAGE } from "@/lib/form-schemas";
import { isFirstInvalid } from "./first-invalid";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * Cambia el globo del navegador ("Completa este campo") por el error bajo el campo, como el resto de la
 * app: borde rojo, ícono y "Este campo es requerido". El navegador igual impide enviar el formulario; se
 * borra al escribir. Otro error nativo (ej: un correo sin @) muestra el texto del navegador.
 * * `error`: el del formulario o el servidor, que tiene prioridad.
 */
export function useRequiredField(error?: string) {
  const [native, setNative] = useState<string>();
  return {
    error: error ?? native,
    onInvalid(event: FormEvent<Control>) {
      event.preventDefault();
      const field = event.currentTarget;
      setNative(field.validity.valueMissing ? REQUIRED_MESSAGE : field.validationMessage);
      // * Sin el globo, el navegador tampoco lleva el foco: va al primer campo con error.
      if (isFirstInvalid(field)) field.focus();
    },
    clear() {
      setNative(undefined);
    },
  };
}
