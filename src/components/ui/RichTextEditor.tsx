"use client";

import dynamic from "next/dynamic";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { continueLine, toggleLines, toggleMark, type LineKind, type MarkKind, type TextEdit } from "@/lib/rich-text";
import { EyeIcon, ListIcon, ListOrderedIcon, MoreVerticalIcon, QuoteIcon, SmileIcon } from "./icons";
import { PickerPopover } from "./PickerPopover";
import { RichText } from "./RichText";
import { Spinner } from "./Spinner";
import { Tooltip } from "./Tooltip";

// * El selector de emojis se descarga recién al abrirlo: la mayoría escribe sin él.
const EmojiPanel = dynamic(() => import("./EmojiPanel").then((module) => module.EmojiPanel), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 w-[19rem] max-w-full items-center justify-center">
      <Spinner className="h-5 w-5" />
    </div>
  ),
});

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
  /** Mientras se envía el formulario. */
  disabled?: boolean;
  placeholder?: string;
  /** Ayuda bajo el campo; por defecto, cómo dar formato. */
  hint?: ReactNode;
  /** Sin el botón de emojis, donde no corresponden (ej: el libro de novedades, un registro formal). */
  emojis?: boolean;
};

const buttons: { kind: MarkKind; label: string; keys: string; glyph: ReactNode }[] = [
  { kind: "bold", label: "Negrita", keys: "Control+B Meta+B", glyph: <span className="font-bold">B</span> },
  { kind: "italic", label: "Cursiva", keys: "Control+I Meta+I", glyph: <span className="font-serif italic">I</span> },
];

const lineButtons: { kind: LineKind; label: string; glyph: ReactNode }[] = [
  { kind: "bullets", label: "Viñetas", glyph: <ListIcon className="h-5 w-5" /> },
  { kind: "numbers", label: "Lista numerada", glyph: <ListOrderedIcon className="h-5 w-5" /> },
  { kind: "quote", label: "Cita", glyph: <QuoteIcon className="h-5 w-5" /> },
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
  return undefined;
}

const toolClass =
  "flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-base transition-colors sm:h-9 sm:min-w-9 hover:bg-accent/15 aria-pressed:bg-primary/12 aria-pressed:text-primary disabled:cursor-not-allowed disabled:opacity-40";

/**
 * * Texto con formato (muro, avisos y solicitudes): una barra con negrita, cursiva, viñetas, lista numerada,
 * * cita y emojis, y "Vista previa". Enter dentro de una lista sigue con la viñeta o el número siguiente.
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
  disabled = false,
  placeholder,
  hint = "Selecciona el texto y elige el formato.",
  emojis = true,
}: Props) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const setValue = (next: string) => {
    if (controlled === undefined) setOwn(next);
    onChange?.(next);
  };
  const [preview, setPreview] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const emojiButton = useRef<HTMLButtonElement>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  // * Solo en el celular: los botones de formato se muestran al tocar los tres puntos.
  const [toolsOpen, setToolsOpen] = useState(false);

  function apply(change: (text: string, start: number, end: number) => TextEdit) {
    const area = ref.current;
    if (!area) return;
    const current = area.value;
    const edit = change(current, area.selectionStart, area.selectionEnd);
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
    <div ref={root}>
      {/* * La barra va junto a la etiqueta, fuera del campo: así el campo y su foco son iguales a los demás. */}
      <div className="mb-1 flex flex-wrap items-end gap-x-2 gap-y-1">
        <label htmlFor={id} className="block text-sm font-semibold">
          {label}
        </label>
        {/*
         * * En el computador, una sola barra con "Vista previa" (el ojo) al final. En el celular no cabe en una fila: junto
         * * a la etiqueta quedan los tres puntos y el ojo, y los botones se despliegan debajo, a lo ancho.
         * * Las cajas se disuelven (`contents`) según el ancho para que los mismos botones sirvan en ambos.
         */}
        <div className="flex items-center gap-1 max-sm:contents sm:ml-auto sm:rounded-xl sm:border sm:border-border sm:bg-background sm:p-0.5">
          <div
            id={`${id}-tools`}
            role="toolbar"
            aria-label="Formato del texto"
            aria-controls={id}
            className={`flex gap-0.5 max-sm:order-3 max-sm:w-full max-sm:justify-between max-sm:rounded-xl max-sm:border max-sm:border-border max-sm:bg-background max-sm:p-0.5 ${toolsOpen ? "" : "max-sm:hidden"}`}
          >
            {buttons.map((button) => (
              <Tooltip key={button.kind} label={button.label}>
                <button
                  type="button"
                  aria-label={button.label}
                  aria-keyshortcuts={button.keys}
                  disabled={preview || disabled}
                  // * Sin robar el foco: la selección del texto sigue ahí al tocar el botón.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => apply((text, start, end) => toggleMark(text, start, end, button.kind))}
                  className={toolClass}
                >
                  {button.glyph}
                </button>
              </Tooltip>
            ))}
            <span aria-hidden className="mx-0.5 h-5 w-px self-center bg-border" />
            {lineButtons.map((button) => (
              <Tooltip key={button.kind} label={button.label}>
                <button
                  type="button"
                  aria-label={button.label}
                  disabled={preview || disabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => apply((text, start, end) => toggleLines(text, start, end, button.kind))}
                  className={toolClass}
                >
                  {button.glyph}
                </button>
              </Tooltip>
            ))}
            {emojis && (
              <Tooltip label="Emoji">
                <button
                  ref={emojiButton}
                  type="button"
                  aria-label="Emoji"
                  aria-haspopup="dialog"
                  aria-expanded={emojiOpen}
                  disabled={preview || disabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setEmojiOpen(!emojiOpen)}
                  className={toolClass}
                >
                  <SmileIcon className="h-5 w-5" />
                </button>
              </Tooltip>
            )}
          </div>
          <div className="flex items-center gap-1 max-sm:order-2 max-sm:ml-auto max-sm:rounded-xl max-sm:border max-sm:border-border max-sm:bg-background max-sm:p-0.5 sm:contents">
            <button
              type="button"
              aria-label="Formato"
              aria-expanded={toolsOpen}
              aria-controls={`${id}-tools`}
              onClick={() => setToolsOpen(!toolsOpen)}
              className={`${toolClass} aria-expanded:bg-primary/12 aria-expanded:text-primary sm:hidden`}
            >
              <MoreVerticalIcon className="h-5 w-5" />
            </button>
            <span aria-hidden className="h-5 w-px bg-border" />
            <Tooltip label="Vista previa">
              <button
                type="button"
                aria-label="Vista previa"
                aria-pressed={preview}
                disabled={disabled}
                onClick={() => setPreview(!preview)}
                className={toolClass}
              >
                <EyeIcon className="h-5 w-5" />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
      {/* * El campo sigue en el formulario durante la vista previa: solo se oculta. */}
      <textarea
        ref={ref}
        id={id}
        name={name}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        aria-describedby={`${id}-hint`}
        aria-invalid={invalid || undefined}
        onBlur={onBlur}
        hidden={preview}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          const area = event.currentTarget;
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing &&
            area.selectionStart === area.selectionEnd
          ) {
            const edit = continueLine(area.value, area.selectionStart);
            if (edit) {
              event.preventDefault();
              apply(() => edit);
            }
            return;
          }
          const kind = shortcut(event);
          if (!kind) return;
          event.preventDefault();
          apply((text, start, end) => toggleMark(text, start, end, kind));
        }}
        className={`block w-full rounded-xl border bg-background px-3 py-3 text-base ${invalid ? "border-danger" : "border-control"}`}
      />
      {preview && (
        <div aria-live="polite" className="min-h-28 rounded-xl border border-dashed border-border px-3 py-3">
          {value.trim() ? <RichText text={value} /> : <p className="text-muted">Aún no hay texto para mostrar.</p>}
        </div>
      )}
      <PickerPopover
        open={emojiOpen}
        onClose={(byKey) => {
          setEmojiOpen(false);
          if (byKey) emojiButton.current?.focus();
        }}
        anchorRef={emojiButton}
        rootRef={root}
        label="Elegir un emoji"
      >
        <EmojiPanel
          onSelect={(emoji) => {
            setEmojiOpen(false);
            apply((text, start, end) => ({
              text: text.slice(0, start) + emoji + text.slice(end),
              start: start + emoji.length,
              end: start + emoji.length,
            }));
          }}
        />
      </PickerPopover>
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
        {hint}
      </p>
    </div>
  );
}
