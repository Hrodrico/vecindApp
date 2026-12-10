"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { toggleMark, type MarkKind } from "@/lib/rich-text";
import { RichText } from "./RichText";
import { Tooltip } from "./Tooltip";

type Props = {
  id: string;
  name: string;
  /** Etiqueta del campo (ej: "Texto (opcional)"). */
  label: ReactNode;
  rows?: number;
  maxLength?: number;
  defaultValue?: string;
  /** Controlado: el formulario guarda el valor (ej: para validarlo al salir del campo). */
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  /** Marca el campo con error (borde rojo, como los demás). */
  invalid?: boolean;
};

const buttons: { kind: MarkKind; label: string; keys: string; glyph: ReactNode }[] = [
  { kind: "bold", label: "Negrita", keys: "Control+B Meta+B", glyph: <span className="font-bold">B</span> },
  { kind: "italic", label: "Cursiva", keys: "Control+I Meta+I", glyph: <span className="font-serif italic">I</span> },
  {
    kind: "strike",
    label: "Tachado",
    keys: "Control+Shift+X Meta+Shift+X",
    glyph: <span className="line-through">S</span>,
  },
];

/**
 * * Atajo de teclado de cada formato, como en Word y Google Docs: Cmd en Mac y Ctrl en el resto. En Mac, Ctrl+B e
 * * Ctrl+I mueven el cursor en cualquier campo de texto y no se le quitan.
 */
function shortcut(event: KeyboardEvent): MarkKind | undefined {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  if (!(mac ? event.metaKey : event.ctrlKey) || event.altKey) return undefined;
  const key = event.key.toLowerCase();
  if (!event.shiftKey && key === "b") return "bold";
  if (!event.shiftKey && key === "i") return "italic";
  if (event.shiftKey && key === "x") return "strike";
  return undefined;
}

const toolClass =
  "flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-base transition-colors sm:h-9 sm:min-w-9 hover:bg-accent/15 aria-pressed:bg-primary/12 aria-pressed:text-primary disabled:cursor-not-allowed disabled:opacity-40";

/**
 * * Texto con formato (publicaciones del muro y detalle de las solicitudes): una barra con negrita, cursiva y tachado, y "Vista previa".
 * * Se sigue escribiendo y guardando con las marcas de WhatsApp (`*negrita*`): la barra solo las pone o las
 * * quita (`toggleMark()`), así lo publicado y lo que se escribe a mano funcionan igual, sin guardar HTML.
 */
export function RichTextEditor({
  id,
  name,
  label,
  rows = 4,
  maxLength,
  defaultValue = "",
  value: controlled,
  onChange,
  onBlur,
  invalid,
}: Props) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const setValue = (next: string) => {
    if (controlled === undefined) setOwn(next);
    onChange?.(next);
  };
  const [preview, setPreview] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  function apply(kind: MarkKind) {
    const area = ref.current;
    if (!area) return;
    const current = area.value;
    const edit = toggleMark(current, area.selectionStart, area.selectionEnd, kind);
    // * Solo se reemplaza lo que cambió, con insertText: así Ctrl+Z deshace el formato.
    let from = 0;
    while (from < current.length && current[from] === edit.text[from]) from++;
    let tail = 0;
    while (
      tail < current.length - from &&
      tail < edit.text.length - from &&
      current[current.length - 1 - tail] === edit.text[edit.text.length - 1 - tail]
    )
      tail++;
    area.focus();
    area.setSelectionRange(from, current.length - tail);
    const inserted = edit.text.slice(from, edit.text.length - tail);
    // ? execCommand está en desuso, pero es la única forma de que el cambio quede en el historial de deshacer.
    let done = false;
    try {
      done = inserted ? document.execCommand("insertText", false, inserted) : document.execCommand("delete");
    } catch {
      // * Sin execCommand (navegadores antiguos), se cambia el valor directo: solo se pierde el deshacer.
    }
    if (!done || area.value !== edit.text) {
      area.value = edit.text;
      setValue(edit.text);
    }
    area.setSelectionRange(edit.start, edit.end);
  }

  return (
    <div>
      {/* * La barra va junto a la etiqueta, fuera del campo: así el campo y su foco son iguales a los demás. */}
      <div className="mb-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <label htmlFor={id} className="block text-sm font-semibold">
          {label}
        </label>
        <div className="flex items-center gap-1 rounded-xl border border-border bg-background p-0.5">
          <div role="toolbar" aria-label="Formato del texto" aria-controls={id} className="flex gap-0.5">
            {buttons.map((button) => (
              <Tooltip key={button.kind} label={button.label}>
                <button
                  type="button"
                  aria-label={button.label}
                  aria-keyshortcuts={button.keys}
                  disabled={preview}
                  // * Sin robar el foco: la selección del texto sigue ahí al tocar el botón.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => apply(button.kind)}
                  className={toolClass}
                >
                  {button.glyph}
                </button>
              </Tooltip>
            ))}
          </div>
          <span aria-hidden className="h-5 w-px bg-border" />
          <button
            type="button"
            aria-pressed={preview}
            onClick={() => setPreview(!preview)}
            className={`${toolClass} text-sm font-semibold`}
          >
            Vista previa
          </button>
        </div>
      </div>
      {/* * El campo sigue en el formulario durante la vista previa: solo se oculta. */}
      <textarea
        ref={ref}
        id={id}
        name={name}
        rows={rows}
        maxLength={maxLength}
        value={value}
        aria-describedby={`${id}-hint`}
        aria-invalid={invalid || undefined}
        onBlur={onBlur}
        hidden={preview}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          const kind = shortcut(event);
          if (!kind) return;
          event.preventDefault();
          apply(kind);
        }}
        className={`block w-full rounded-xl border bg-background px-3 py-3 text-base ${invalid ? "border-danger" : "border-border"}`}
      />
      {preview && (
        <div aria-live="polite" className="min-h-28 rounded-xl border border-dashed border-border px-3 py-3">
          {value.trim() ? <RichText text={value} /> : <p className="text-muted">Aún no hay texto para mostrar.</p>}
        </div>
      )}
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
        Selecciona el texto y elige el formato.
      </p>
    </div>
  );
}
