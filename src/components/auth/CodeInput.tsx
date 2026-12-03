"use client";

import { useState } from "react";
import styles from "./CodeInput.module.css";

type Props = {
  id: string;
  name: string;
  /** Id del texto de ayuda (a dónde se envió el código). */
  describedBy?: string;
  invalid?: boolean;
};

const LENGTH = 6;
const GROUP = 3;

/** Solo dígitos y como máximo los 6 del código (al pegar "123 456" o "Código: 123456" queda "123456"). */
export function codeInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, LENGTH);
}

/**
 * Código de ingreso en 6 casillas (3 y 3), como en las apps de verificación.
 * * Es un solo campo real, transparente sobre las casillas: así funcionan pegar el código, el
 * * autocompletado del celular (`one-time-code`), el lector de pantalla y el envío sin pasos extra.
 */
export function CodeInput({ id, name, describedBy, invalid = false }: Props) {
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  // * La casilla que sigue (o la última, si ya está completo) se marca como la activa.
  const active = Math.min(code.length, LENGTH - 1);

  const box = (index: number) => (
    <span
      key={index}
      className={`flex h-14 max-w-12 flex-1 items-center justify-center rounded-xl border-2 bg-background text-2xl font-bold tabular-nums transition ${
        focused && index === active ? "border-primary" : invalid ? "border-danger" : "border-border"
      }`}
    >
      {code[index] ?? ""}
    </span>
  );

  return (
    <div className="relative">
      <div aria-hidden className="flex justify-center gap-4">
        {[0, GROUP].map((start) => (
          <div key={start} className="flex flex-1 justify-center gap-2">
            {Array.from({ length: GROUP }, (_, i) => box(start + i))}
          </div>
        ))}
      </div>
      <input
        id={id}
        name={name}
        required
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={LENGTH}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        onInput={(event) => {
          // * No controlado: si se escribe antes de que cargue la página, no se pierde.
          const value = codeInput(event.currentTarget.value);
          event.currentTarget.value = value;
          setCode(value);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // * Al terminar la acción, React vacía el formulario: las casillas también.
        ref={(input) => {
          const form = input?.form;
          if (!form) return;
          const onReset = () => setCode("");
          form.addEventListener("reset", onReset);
          return () => form.removeEventListener("reset", onReset);
        }}
        // * text-base: con menos de 16 px, Safari en iPhone acerca la página al tocar el campo.
        className={`${styles.input} absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent`}
      />
    </div>
  );
}
