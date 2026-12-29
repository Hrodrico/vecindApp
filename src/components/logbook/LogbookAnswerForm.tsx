"use client";

import { startTransition, useEffect, useRef, useState, type ReactNode } from "react";
import { MAX_LOGBOOK_RESPONSE } from "@/lib/logbook";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { TextareaField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { PencilIcon } from "@/components/ui/icons";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  /** Recibe `id`, `response` e `intent` (`answer`, `close` o `reopen`). */
  action: ResultAction;
  id: string;
  closed: boolean;
  /** La respuesta que ya tiene, para corregirla. */
  response: string | null;
  /** La respuesta guardada como se lee (con quién y cuándo); al corregirla la reemplaza el campo. */
  children?: ReactNode;
};

/**
 * * La respuesta de la administración o del comité a un reclamo, que la caseta lee en el libro. Se guarda sola o
 * * cerrando el reclamo; guardada, se ve como texto y se corrige con "Editar respuesta". Uno cerrado se puede reabrir.
 */
export function LogbookAnswerForm({ action, id, closed, response, children }: Props) {
  const [text, setText] = useState(response ?? "");
  const [correcting, setCorrecting] = useState(false);
  // * El foco sigue al cambio: al corregir, al campo; al guardar o cancelar, de vuelta a "Editar respuesta".
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  const [state, formAction, pending] = useResultAction(async (previous: ActionResult, formData: FormData) => {
    const result = await action(previous, formData);
    if (result.status === "success") {
      toggled.current = formData.get("intent") === "answer";
      // * Junto con la página ya actualizada: si no, se alcanza a ver la respuesta anterior.
      startTransition(() => setCorrecting(false));
    }
    return result;
  }, idle);
  const editing = !closed && (correcting || !response);

  useEffect(() => {
    if (!toggled.current) return;
    const target = editing ? fieldRef.current : editRef.current;
    if (!target) return;
    toggled.current = false;
    target.focus();
  }, [editing]);

  function toggle(next: boolean) {
    toggled.current = true;
    setText(response ?? "");
    setCorrecting(next);
  }

  if (!editing) {
    return (
      <form action={formAction} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="response" value={response ?? ""} />
        {children}
        <FormMessage state={state} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            name="intent"
            value={closed ? "reopen" : "close"}
            disabled={pending}
            className={`${buttonClass(closed ? "secondary" : "primary")} w-full sm:w-auto`}
          >
            {closed ? "Reabrir reclamo" : "Cerrar reclamo"}
          </button>
          {!closed && (
            <button
              ref={editRef}
              type="button"
              disabled={pending}
              onClick={() => toggle(true)}
              className={`${buttonClass("secondary")} w-full sm:w-auto`}
            >
              <PencilIcon className="h-4 w-4 shrink-0" />
              Editar respuesta
            </button>
          )}
        </div>
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <TextareaField
        ref={fieldRef}
        id={`answer-${id}`}
        name="response"
        label="Respuesta para la caseta"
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
          Responder y cerrar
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
        {response && (
          <button
            type="button"
            disabled={pending}
            onClick={() => toggle(false)}
            className={`${buttonClass("secondary")} w-full sm:w-auto`}
          >
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
