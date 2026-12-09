"use client";

import { useState, type FormEvent } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import type { PhotoRules } from "@/types/site";
import { PhotoPicker } from "./PhotoPicker";
import type { ActionResult } from "./action-result";
import { FormMessage } from "./FormMessage";

type Props = {
  /** Campos que viajan con cada foto (ej: `{ postId }` o `{ requestId, kind }`). */
  fields: Record<string, string>;
  /** Fotos que aún caben. */
  remaining: number;
  rules: PhotoRules;
  /** Dónde se agregan, para el aviso de que no caben más (ej: "esta publicación"). */
  target: string;
  /** Recibe `fields` y `photo` (ya comprimida). */
  action: (formData: FormData) => Promise<ActionResult>;
};

type Status = ActionResult | { status: "working"; message: string };

/**
 * Agrega fotos a algo ya creado (ej: el autor de una publicación olvidó una, o la gestión sube las
 * del trabajo hecho). Se comprimen en el celular y se suben de a una; el servidor las vuelve a validar.
 */
export function AddPhotosForm({ fields, remaining, rules, target, action }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const working = status.status === "working";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length) return;
    let added = 0;
    try {
      // * Primero se comprimen todas: si una foto no sirve, no se sube ninguna.
      const photos = [];
      for (const [index, file] of files.entries()) {
        setStatus({ status: "working", message: `Comprimiendo foto ${index + 1} de ${files.length}…` });
        photos.push(await compressPhoto(file, rules));
      }
      for (const [index, photo] of photos.entries()) {
        setStatus({ status: "working", message: `Subiendo foto ${index + 1} de ${photos.length}…` });
        const upload = new FormData();
        for (const [name, value] of Object.entries(fields)) upload.set(name, value);
        appendPhoto(upload, photo);
        const result = await action(upload);
        if (result.status === "error") throw new Error(result.message);
        added++;
      }
      setFiles([]);
      setStatus({ status: "success", message: added === 1 ? "Se agregó 1 foto." : `Se agregaron ${added} fotos.` });
    } catch (error) {
      // * Las que alcanzaron a subir quedan guardadas; se quitan de la selección.
      setFiles((current) => current.slice(added));
      const reason =
        error instanceof Error && error.message ? error.message : "No se pudo subir la foto. Inténtalo de nuevo.";
      setStatus({ status: "error", message: added ? `Se agregaron ${added}, pero falló una: ${reason}` : reason });
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-muted">
        {remaining === 1 ? "Cabe 1 foto más" : `Caben ${remaining} fotos más`}; se comprimen antes de subir.
      </p>
      <PhotoPicker
        files={files}
        onChange={setFiles}
        max={remaining}
        onOverflow={() => setStatus({ status: "error", message: `Solo caben ${remaining} fotos más en ${target}.` })}
        disabled={working}
        label="Elegir fotos"
      />
      <FormMessage state={status} reserveSpace />
      {files.length > 0 && (
        <button
          type="submit"
          disabled={working}
          className="min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none"
        >
          {working ? "Subiendo…" : files.length === 1 ? "Subir 1 foto" : `Subir ${files.length} fotos`}
        </button>
      )}
    </form>
  );
}
