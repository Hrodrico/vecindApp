"use client";

import { useEffect, useState } from "react";
import { pinInput } from "@/lib/concierges";
import { FieldError } from "@/components/ui/FormField";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/Tooltip";
import styles from "./PinField.module.css";

type Props = {
  id: string;
  name: string;
  label: string;
  /** 4 o 6 dígitos (`concierge_pin_length`). */
  length: number;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  hint?: string;
  error?: string;
  /** Nombre del ojo; distinto en cada campo si hay dos (ej: "Mostrar el PIN repetido"). */
  revealLabel?: string;
  /** Otro texto que describe el campo (ej: un aviso fuera de él). */
  describedBy?: string;
  /** Centrado (pantalla del turno); a la izquierda dentro de un formulario. */
  centered?: boolean;
};

/** Cuánto se ve el PIN al tocar el ojo: lo justo para revisarlo, sin que quede a la vista en la caseta. */
export const REVEAL_MS = 5000;

/**
 * PIN en casillas grandes, como el código de ingreso, con puntos en vez de dígitos y un ojo para verlo unos
 * segundos (si se equivocó al escribir). Se oculta solo: la caseta es un lugar con gente alrededor.
 * * Es un solo campo real, transparente sobre las casillas (ver CodeInput): sirven el teclado numérico, borrar,
 * * el lector de pantalla y el envío sin pasos extra.
 */
export function PinField({
  id,
  name,
  label,
  length,
  value,
  onChange,
  onBlur,
  hint,
  error,
  revealLabel = "Mostrar el PIN",
  centered = false,
  describedBy,
}: Props) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!revealed) return;
    const timer = setTimeout(() => setRevealed(false), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [revealed]);

  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  // * La casilla que sigue (o la última, si ya está completo) se marca como la activa.
  const active = Math.min(value.length, length - 1);

  return (
    <div className={centered ? "flex flex-col items-center text-center" : undefined}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {/* * Centrado, el ojo queda a la derecha sin correr las casillas: un espacio igual a la izquierda. */}
      <div className="flex items-center gap-2">
        {centered && <span aria-hidden className="w-11 shrink-0 max-[380px]:hidden" />}
        <div className="relative">
          <div aria-hidden className="flex gap-2">
            {Array.from({ length }, (_, index) => (
              <span
                key={index}
                data-digit
                className={`flex h-14 w-12 items-center justify-center rounded-xl border-2 bg-background font-mono text-2xl font-bold tabular-nums transition max-[380px]:w-10 ${
                  focused && index === active ? "border-primary" : error ? "border-danger" : "border-control"
                }`}
              >
                {value[index] &&
                  (revealed ? (
                    value[index]
                  ) : (
                    <span
                      data-masked
                      className="h-3.5 w-3.5 rounded-full bg-foreground forced-colors:bg-[CanvasText]"
                    />
                  ))}
              </span>
            ))}
          </div>
          <input
            id={id}
            name={name}
            type={revealed ? "text" : "password"}
            inputMode="numeric"
            autoComplete="off"
            maxLength={length}
            value={value}
            aria-describedby={[describedBy, hintId, errorId].filter(Boolean).join(" ") || undefined}
            aria-invalid={error ? true : undefined}
            onChange={(event) => onChange(pinInput(event.target.value, length))}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              onBlur?.();
            }}
            // * text-base: con menos de 16 px, Safari en iPhone acerca la página al tocar el campo.
            className={`${styles.input} absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent forced-color-adjust-none outline-none selection:bg-transparent`}
          />
        </div>
        {/* * Nombre fijo y el estado en aria-pressed (cambiar ambos se lee doble); el globo dice qué hará. */}
        <Tooltip label={revealed ? "Ocultar PIN" : "Ver el PIN unos segundos"} describes>
          <button
            type="button"
            aria-label={revealLabel}
            aria-pressed={revealed}
            aria-controls={id}
            onClick={() => setRevealed((current) => !current)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-accent/25 hover:text-foreground"
          >
            {revealed ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
          </button>
        </Tooltip>
      </div>
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
