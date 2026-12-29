"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";

/** Lo que se enviaría, para comparar (sin los campos internos de React, que parten con "$"). */
const contents = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form)].filter(([name]) => !name.startsWith("$")));

/**
 * Lo guardado al abrir la página: los valores que mandó el servidor, no los que se ven. Al volver con "atrás", el
 * navegador repone lo elegido sin guardar, y ese cambio tiene que contar como tal.
 */
function initial(form: HTMLFormElement) {
  const copy = form.cloneNode(true) as HTMLFormElement;
  copy.reset();
  return contents(copy);
}

/**
 * * Un formulario de ajustes: sigue en pantalla al guardar (no hay una lista a la que volver). Por eso su botón
 * * (`SettingsButton`) parte apagado, se enciende al cambiar algo y se vuelve a apagar al guardar: junto con la
 * * notificación, se nota que quedó guardado. Con un error, lo escrito se conserva y el botón sigue encendido.
 *
 * `form` va en el `<form>` y `button` en `SettingsButton`.
 */
export function useSettingsForm(action: ResultAction) {
  const [state, formAction, pending] = useActionState(action, idle);
  const ref = useRef<HTMLFormElement>(null);
  const saved = useRef<string>(undefined);
  const sent = useRef<{ from: typeof state; contents: string }>(undefined);
  const [changed, setChanged] = useState(false);

  function compare() {
    if (ref.current) setChanged(contents(ref.current) !== saved.current);
  }

  // * En cada render y no solo al escribir: algunos campos cambian por su estado (ej: elegir la hora en la ventana).
  useEffect(() => {
    if (!ref.current) return;
    saved.current ??= initial(ref.current);
    if (sent.current && sent.current.from !== state) {
      if (state.status === "success") saved.current = sent.current.contents;
      sent.current = undefined;
    }
    compare();
  });

  return {
    state,
    form: {
      ref,
      // * Sin JavaScript se envía igual.
      action: formAction,
      onChange: compare,
      onSubmit(event: FormEvent<HTMLFormElement>) {
        // * Se envía a mano para que React no reinicie los campos: con un error se perdía lo escrito.
        event.preventDefault();
        const form = event.currentTarget;
        const now = contents(form);
        if (pending || now === saved.current) return;
        sent.current = { from: state, contents: now };
        const data = new FormData(form);
        startTransition(() => formAction(data));
      },
    },
    button: { pending, changed },
  };
}
