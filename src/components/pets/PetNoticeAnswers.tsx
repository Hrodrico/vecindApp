"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { useResultAction } from "@/components/ui/useNotifyResult";

/** `confirm`: lo que se pregunta antes de enviar esa respuesta. */
export type PetNoticeAnswerItem = { value: string; label: string; confirm?: { question: string; button: string } };

type Props = {
  noticeId: string;
  /** La principal primero. */
  answers: PetNoticeAnswerItem[];
  /** Recibe `id` y `answer`. */
  action: ResultAction;
};

/**
 * Lo que responde la casa a un aviso. Un solo formulario: mientras una respuesta se envía, no se puede tocar otra. La
 * que lleva `confirm` se pregunta antes, porque un toque por error cierra el aviso con la mascota aún suelta.
 */
export function PetNoticeAnswers({ noticeId, answers, action }: Props) {
  const [, formAction, pending] = useResultAction(action, idle, { errors: true });
  const [asking, setAsking] = useState(false);
  const question = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const toConfirm = asking ? answers.find((answer) => answer.confirm) : undefined;

  // * El botón tocado desaparece: el foco pasa a la pregunta y, al volver, al botón que la abrió.
  function ask(open: boolean) {
    flushSync(() => setAsking(open));
    (open ? question : opener).current?.focus();
  }

  return (
    <form action={formAction} aria-busy={pending || undefined} className="pt-1">
      <input type="hidden" name="id" value={noticeId} />
      <fieldset disabled={pending} className="flex flex-wrap gap-2">
        {toConfirm?.confirm ? (
          <>
            <p ref={question} tabIndex={-1} className="w-full text-sm font-semibold">
              {toConfirm.confirm.question}
            </p>
            <button type="submit" name="answer" value={toConfirm.value} className={buttonClass("primary", "sm")}>
              {toConfirm.confirm.button}
            </button>
            <button type="button" onClick={() => ask(false)} className={buttonClass("secondary", "sm")}>
              Volver
            </button>
          </>
        ) : (
          answers.map((answer, index) => (
            <button
              key={answer.value}
              ref={answer.confirm ? opener : undefined}
              type="submit"
              name="answer"
              value={answer.value}
              // * Sin JavaScript no hay pregunta: la respuesta se envía igual.
              onClick={
                answer.confirm
                  ? (event) => {
                      event.preventDefault();
                      ask(true);
                    }
                  : undefined
              }
              className={buttonClass(index === 0 ? "primary" : "secondary", "sm")}
            >
              {answer.label}
            </button>
          ))
        )}
      </fieldset>
    </form>
  );
}
