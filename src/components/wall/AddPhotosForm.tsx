"use client";

import { useState, type FormEvent } from "react";
import { compressPhoto } from "@/lib/image-compress";
import type { WallRules } from "@/types/site";
import { PhotoPicker } from "./PhotoPicker";
import type { FormState } from "./types";

type Props = {
  postId: string;
  /** Fotos que aún caben en la publicación. */
  remaining: number;
  rules: WallRules;
  /** Recibe `postId` y `photo` (ya comprimida). */
  action: (formData: FormData) => Promise<FormState>;
};

type Status = FormState | { status: "working"; message: string };

/**
 * Agrega fotos a una publicación ya publicada (ej: su autor olvidó una). Igual que al publicar,
 * se comprimen en el celular y se suben de a una; el servidor las vuelve a validar.
 */
export function AddPhotosForm({ postId, remaining, rules, action }: Props) {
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
        upload.set("postId", postId);
        upload.set("photo", photo.blob);
        const result = await action(upload);
        if (result.status === "error") throw new Error(result.message);
        added++;
      }
      setFiles([]);
      setStatus({ status: "success", message: added === 1 ? "Se agregó 1 foto." : `Se agregaron ${added} fotos.` });
    } catch (error) {
      // * Las que alcanzaron a subir quedan en la publicación; se quitan de la selección.
      setFiles((current) => current.slice(added));
      const reason = error instanceof Error && error.message ? error.message : "No se pudo subir la foto. Inténtalo de nuevo.";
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
        onOverflow={() => setStatus({ status: "error", message: `Solo caben ${remaining} fotos más en esta publicación.` })}
        disabled={working}
        label="Elegir fotos"
      />
      <div aria-live="polite" className="min-h-6">
        {status.status !== "idle" && (
          <p role={status.status === "error" ? "alert" : "status"} className={status.status === "error" ? "font-semibold" : "font-semibold text-primary"}>
            {status.message}
          </p>
        )}
      </div>
      {files.length > 0 && (
        <button
          type="submit"
          disabled={working}
          className="min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {working ? "Subiendo…" : files.length === 1 ? "Subir 1 foto" : `Subir ${files.length} fotos`}
        </button>
      )}
    </form>
  );
}
