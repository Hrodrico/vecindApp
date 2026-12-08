"use client";

import { useEffect, useMemo, type ChangeEvent } from "react";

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
};

/** Elige fotos del celular con vista previa local; no sube nada (eso lo hace quien lo usa). */
export function PhotoPicker({ files, onChange, max, onOverflow, disabled = false, label = "Agregar fotos" }: Props) {
  // * Vistas previas locales; se liberan al cambiar la selección.
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])].filter((file) => file.type.startsWith("image/"));
    if (files.length + chosen.length > max) onOverflow();
    onChange([...files, ...chosen].slice(0, max));
    event.target.value = "";
  }

  return (
    <div className="space-y-2">
      {previews.length > 0 && (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {previews.map((url, index) => (
            <li key={url} className="relative aspect-square overflow-hidden rounded-xl bg-surface">
              {/* * Vista previa local (blob:), no pasa por next/image: aún no existe en el servidor. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Foto ${index + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
                aria-label={`Quitar la foto ${index + 1}`}
                className="absolute top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-background/85 text-sm font-bold"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length < max && (
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border px-4 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-primary motion-reduce:transform-none">
          {label}
          <input type="file" accept="image/*" multiple onChange={pick} disabled={disabled} className="sr-only" />
        </label>
      )}
    </div>
  );
}
