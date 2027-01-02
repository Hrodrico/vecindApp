"use client";

import { useEffect, useMemo, useRef, type ChangeEvent } from "react";
import { WallIcon } from "@/components/ui/icons";
import { moveFocusIfLost } from "@/components/ui/keep-focus";

type Props = {
  files: File[];
  onChange: (files: File[]) => void;
  /** Cuántas fotos se pueden elegir. */
  max: number;
  /** Se llama si se eligieron más de las permitidas (las sobrantes se descartan). */
  onOverflow: () => void;
  disabled?: boolean;
  /** Texto del botón para elegir fotos. */
  label?: string;
  /** Con él, el mismo botón acepta también un PDF (ej: un comunicado), que se entrega aparte de las fotos. */
  onPdf?: (file: File) => void;
};

const isPdfFile = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** Elige fotos del celular con vista previa local; no sube nada (eso lo hace quien lo usa). */
export function PhotoPicker({
  files,
  onChange,
  max,
  onOverflow,
  disabled = false,
  label = "Agregar fotos",
  onPdf,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // * Vistas previas locales; se liberan al cambiar la selección.
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const all = [...(event.target.files ?? [])];
    const chosen = all.filter((file) => file.type.startsWith("image/"));
    const pdf = all.find(isPdfFile);
    if (pdf) onPdf?.(pdf);
    if (files.length + chosen.length > max) onOverflow();
    // * Al llegar al máximo el botón de agregar desaparece: el foco sigue en "Quitar" de la última foto.
    moveFocusIfLost(() => listRef.current?.querySelector<HTMLElement>("li:last-child button"));
    onChange([...files, ...chosen].slice(0, max));
    event.target.value = "";
  }

  return (
    <div className="space-y-2">
      {previews.length > 0 && (
        <ul ref={listRef} className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {previews.map((url, index) => (
            <li key={url} className="relative aspect-square overflow-hidden rounded-xl bg-surface">
              {/* * Vista previa local (blob:), no pasa por next/image: aún no existe en el servidor. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Foto ${index + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  moveFocusIfLost(() => inputRef.current);
                  onChange(files.filter((_, i) => i !== index));
                }}
                aria-label={`Quitar la foto ${index + 1}`}
                className="absolute top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-background/85 text-sm font-bold"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {(files.length < max || onPdf) && (
        // * Recuadro punteado con el ícono, como "+ Agregar…": un botón chico pasaba inadvertido.
        <label className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-control px-4 text-sm font-semibold transition-colors duration-200 hover:border-accent hover:bg-accent/15 has-focus-visible:outline-2 has-focus-visible:outline-primary has-disabled:cursor-not-allowed has-disabled:opacity-50">
          <WallIcon className="h-5 w-5 shrink-0 text-primary" />
          {label}
          <input
            ref={inputRef}
            type="file"
            accept={onPdf ? "image/*,application/pdf" : "image/*"}
            // * Con una sola foto, el celular deja elegir solo una: no se descartan otras sin avisar.
            multiple={max > 1 || Boolean(onPdf)}
            onChange={pick}
            disabled={disabled}
            className="sr-only"
          />
        </label>
      )}
    </div>
  );
}
