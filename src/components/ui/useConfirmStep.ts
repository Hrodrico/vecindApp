"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";

/**
 * Una pregunta que reemplaza al botón antes de hacer algo que no se deshace. El botón tocado desaparece: el foco pasa a
 * la pregunta (`questionRef`, con `tabIndex={-1}`) y, al volver, al botón que la abrió (`openerRef`).
 */
export function useConfirmStep() {
  const [asking, setAsking] = useState(false);
  const questionRef = useRef<HTMLParagraphElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  function ask(open: boolean) {
    flushSync(() => setAsking(open));
    (open ? questionRef : openerRef).current?.focus();
  }
  return { asking, setAsking, ask, questionRef, openerRef };
}
