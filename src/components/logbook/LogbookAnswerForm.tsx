"use client";

import { useActionState, useState } from "react";
import { MAX_LOGBOOK_RESPONSE } from "@/lib/logbook";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { TextareaField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";

type Props = {
  /** Recibe `id`, `response` e `intent` (`answer`, `close` o `reopen`). */
  action: ResultAction;
  id: string;
  closed: boolean;
  /** La respuesta que ya tiene, para corregirla. */
  response: string | null;
};

/**
 * * La respuesta de la administración o del comité a un reclamo, que la caseta lee en el libro. Se guarda sola o
 * * cerrando el reclamo; uno cerrado se puede reabrir.
 */
export function LogbookAnswerForm({ action, id, closed, response }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [text, setText] = useState(response ?? "");

  if (closed) {
    return (
      <form action={formAction} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <FormMessage state={state} />
        <button
          type="submit"
          name="intent"
          value="reopen"
          disabled={pending}
          className={`${buttonClass("secondary")} w-full sm:w-auto`}
        >
          Reabrir reclamo
        </button>
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <TextareaField
        id={`answer-${id}`}
        name="response"
        label={response ? "Respuesta" : "Respuesta para la caseta"}
        hint="La lee la caseta en el libro. Los vecinos no la ven."
        rows={3}
        maxLength={MAX_LOGBOOK_RESPONSE}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <FormMessage state={state} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          name="intent"
          value="close"
          disabled={pending}
          className={`${buttonClass("primary")} w-full sm:w-auto`}
        >
          {response && text.trim() === response ? "Cerrar reclamo" : "Responder y cerrar"}
        </button>
        <button
          type="submit"
          name="intent"
          value="answer"
          disabled={pending || !text.trim() || text.trim() === response}
          className={`${buttonClass("secondary")} w-full sm:w-auto`}
        >
          Guardar sin cerrar
        </button>
      </div>
    </form>
  );
}
