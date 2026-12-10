"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { FieldError } from "@/components/ui/FormField";
import { buttonClass } from "@/components/ui/button-styles";
import { ClipboardIcon } from "@/components/ui/icons";
import { REQUIRED_MESSAGE } from "@/lib/form-schemas";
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

const noSubscribe = () => () => {};
/** Si el navegador deja leer lo copiado (en http sin TLS o navegadores antiguos, no). */
const canPaste = () => typeof navigator.clipboard?.readText === "function";

/**
 * Código de ingreso en 6 casillas (3 y 3), como en las apps de verificación, con "Pegar código": el correo
 * no puede tener un botón para copiarlo (sin JavaScript), pero un toque lo selecciona entero.
 * * Es un solo campo real, transparente sobre las casillas: así funcionan pegar el código, el
 * * autocompletado del celular (`one-time-code`), el lector de pantalla y el envío sin pasos extra.
 */
export function CodeInput({ id, name, describedBy, invalid = false }: Props) {
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [pasteError, setPasteError] = useState<string>();
  // * En vez del globo del navegador, el error bajo las casillas (como en el resto de la app).
  const [nativeError, setNativeError] = useState<string>();
  const marked = invalid || Boolean(nativeError);
  const inputRef = useRef<HTMLInputElement>(null);
  const pasteAvailable = useSyncExternalStore(noSubscribe, canPaste, () => false);

  const fill = (value: string) => {
    const input = inputRef.current;
    if (!input) return;
    input.value = value;
    setCode(value);
  };

  async function paste() {
    setPasteError(undefined);
    try {
      const value = codeInput(await navigator.clipboard.readText());
      if (value.length === LENGTH) {
        fill(value);
        // * Listo para "Ingresar" (o Enter) sin otro toque.
        inputRef.current?.focus();
        return;
      }
      setPasteError("Lo copiado no es un código de 6 dígitos. Cópialo de nuevo desde el correo.");
    } catch {
      // * Sin permiso para leer lo copiado: se pega a mano en el campo.
      setPasteError("No pudimos leer lo copiado. Mantén presionadas las casillas y elige Pegar.");
    }
    inputRef.current?.focus();
  }
  // * La casilla que sigue (o la última, si ya está completo) se marca como la activa.
  const active = Math.min(code.length, LENGTH - 1);

  const box = (index: number) => (
    <span
      key={index}
      data-digit
      className={`flex h-14 w-12 items-center justify-center rounded-xl border-2 bg-background font-mono text-2xl font-bold tabular-nums transition max-[380px]:w-9 ${
        focused && index === active ? "border-primary" : marked ? "border-danger" : "border-border"
      }`}
    >
      {code[index] ?? ""}
    </span>
  );

  return (
    <div>
      <div className="relative">
        {/* * Dos grupos de 3 juntos, con un guion entre ellos: se lee como "123-456" (como en el correo). */}
        <div aria-hidden className="flex items-center justify-center gap-2">
          {Array.from({ length: GROUP }, (_, i) => box(i))}
          <span className="w-3 text-center text-xl font-bold text-muted">-</span>
          {Array.from({ length: GROUP }, (_, i) => box(GROUP + i))}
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
          aria-invalid={marked || undefined}
          onInvalid={(event) => {
            event.preventDefault();
            setNativeError(event.currentTarget.validity.valueMissing ? REQUIRED_MESSAGE : "El código tiene 6 dígitos.");
            event.currentTarget.focus();
          }}
          onInput={(event) => {
            setNativeError(undefined);
            // * No controlado: si se escribe antes de que cargue la página, no se pierde.
            const value = codeInput(event.currentTarget.value);
            event.currentTarget.value = value;
            setCode(value);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // * Al terminar la acción, React vacía el formulario: las casillas también.
          ref={(input) => {
            inputRef.current = input;
            const form = input?.form;
            if (!form) return;
            const onReset = () => {
              setCode("");
              setPasteError(undefined);
            };
            form.addEventListener("reset", onReset);
            return () => form.removeEventListener("reset", onReset);
          }}
          // * text-base: con menos de 16 px, Safari en iPhone acerca la página al tocar el campo.
          className={`${styles.input} absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent`}
        />
      </div>
      {nativeError && (
        <div className="flex justify-center">
          <FieldError>{nativeError}</FieldError>
        </div>
      )}
      {pasteAvailable && (
        <div className="mt-2 text-center">
          {/* * type="button": pegar no envía el formulario. */}
          <button type="button" onClick={paste} className={buttonClass("secondary", "sm")}>
            <ClipboardIcon aria-hidden className="h-4 w-4 text-primary" />
            Pegar código
          </button>
          {pasteError && (
            <p role="status" className="text-sm text-muted">
              {pasteError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
