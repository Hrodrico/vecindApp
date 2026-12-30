"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass } from "./button-styles";
import { useConfirmStep } from "./useConfirmStep";

type Props = {
  label: string;
  /** Lo que se pregunta antes de enviar. */
  question: string;
  /** El botón que envía, ej: "Sí, enviar". */
  confirmLabel: string;
  variant?: "primary" | "secondary";
  size?: "sm" | "md";
  className?: string;
};

/**
 * Botón de enviar que pregunta antes, para lo que no se deshace con un toque. Va dentro de un `ActionForm`. Primero
 * revisa los campos: no pregunta por un formulario incompleto. Sin JavaScript no hay pregunta y se envía igual.
 */
export function ConfirmSubmit({
  label,
  question,
  confirmLabel,
  variant = "primary",
  size = "md",
  className = "",
}: Props) {
  const { pending } = useFormStatus();
  const { asking, setAsking, ask, questionRef, openerRef } = useConfirmStep();
  // * Con la respuesta (éxito o error), vuelve el botón inicial.
  const [wasPending, setWasPending] = useState(pending);
  if (wasPending !== pending) {
    setWasPending(pending);
    if (!pending) setAsking(false);
  }

  if (!asking)
    return (
      <button
        ref={openerRef}
        type="submit"
        onClick={(event) => {
          event.preventDefault();
          if (event.currentTarget.form?.reportValidity()) ask(true);
        }}
        className={`${buttonClass(variant, size)} ${className}`}
      >
        {label}
      </button>
    );
  return (
    <div className="flex w-full flex-wrap gap-2">
      <p ref={questionRef} tabIndex={-1} className="w-full text-sm font-semibold">
        {question}
      </p>
      <button type="submit" className={buttonClass("primary", size)}>
        {confirmLabel}
      </button>
      <button type="button" onClick={() => ask(false)} className={buttonClass("secondary", size)}>
        Volver
      </button>
    </div>
  );
}
