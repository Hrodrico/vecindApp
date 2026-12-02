"use client";

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { compressPhoto } from "@/lib/image-compress";
import type { WallRules } from "@/types/site";
import { FormatHint } from "./FormatHint";
import type { FormState } from "./types";

type Option = { value: string; label: string };

type Props = {
  /** Etiquetas activas. */
  tags: Option[];
  rules: WallRules;
  maxTitle: number;
  maxBody: number;
  /** Paso 1: valida el texto y crea el borrador; devuelve su id. */
  startAction: (fields: { title: string; body: string; tagId: string; photoCount: number }) => Promise<FormState & { postId?: string }>;
  /** Paso 2: recibe `postId`, `sortOrder` y `photo` (ya comprimida). */
  uploadAction: (formData: FormData) => Promise<FormState>;
  /** Paso 3: publica el borrador. */
  publishAction: (postId: string) => Promise<FormState>;
  /** Si algo falla, descarta el borrador. */
  discardAction: (postId: string) => Promise<void>;
};

type Status = FormState | { status: "working"; message: string };

const fieldClass = "w-full rounded-xl border border-border bg-background px-3 text-base";
const labelClass = "mb-1 block text-sm font-semibold";

/**
 * Nueva publicación del muro. Las fotos se comprimen en el celular (tamaño y peso de la config)
 * y se suben de a una; el servidor las vuelve a validar. Requiere JavaScript.
 */
export function WallComposer({ tags, rules, maxTitle, maxBody, startAction, uploadAction, publishAction, discardAction }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const [formKey, setFormKey] = useState(0);
  const working = status.status === "working";

  // * Vistas previas locales (no se suben hasta publicar); se liberan al cambiar la selección.
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])].filter((file) => file.type.startsWith("image/"));
    const next = [...files, ...chosen].slice(0, rules.maxPhotosPerPost);
    if (files.length + chosen.length > rules.maxPhotosPerPost) {
      setStatus({ status: "error", message: `Puedes subir hasta ${rules.maxPhotosPerPost} fotos por publicación.` });
    }
    setFiles(next);
    event.target.value = "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {
      title: String(data.get("title") ?? ""),
      body: String(data.get("body") ?? ""),
      tagId: String(data.get("tagId") ?? ""),
      photoCount: files.length,
    };

    let postId: string | undefined;
    try {
      // * Primero se comprimen todas: si una foto no sirve, no se crea nada.
      const photos = [];
      for (const [index, file] of files.entries()) {
        setStatus({ status: "working", message: `Comprimiendo foto ${index + 1} de ${files.length}…` });
        photos.push(await compressPhoto(file, rules));
      }

      setStatus({ status: "working", message: "Guardando…" });
      const started = await startAction(fields);
      if (started.status === "error" || !started.postId) {
        setStatus(started.status === "error" ? started : { status: "error", message: "No se pudo publicar." });
        return;
      }
      postId = started.postId;

      for (const [index, photo] of photos.entries()) {
        setStatus({ status: "working", message: `Subiendo foto ${index + 1} de ${photos.length}…` });
        const upload = new FormData();
        upload.set("postId", postId);
        upload.set("sortOrder", String(index));
        upload.set("photo", photo.blob);
        const uploaded = await uploadAction(upload);
        if (uploaded.status === "error") throw new Error(uploaded.message);
      }

      const published = await publishAction(postId);
      setStatus(published);
      if (published.status === "success") {
        setFiles([]);
        setFormKey((key) => key + 1);
      }
    } catch (error) {
      if (postId) await discardAction(postId);
      setStatus({
        status: "error",
        message: error instanceof Error && error.message ? error.message : "No se pudo publicar. Inténtalo de nuevo.",
      });
    }
  }

  return (
    <form key={formKey} onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="post-title" className={labelClass}>
          Título
        </label>
        <input id="post-title" name="title" required maxLength={maxTitle} className={`${fieldClass} h-12`} />
      </div>
      <div>
        <label htmlFor="post-body" className={labelClass}>
          Texto <span className="font-normal text-muted">(opcional)</span>
        </label>
        <textarea id="post-body" name="body" rows={4} maxLength={maxBody} aria-describedby="post-body-hint" className={`${fieldClass} py-3`} />
        <FormatHint id="post-body-hint" />
      </div>
      <div>
        <label htmlFor="post-tag" className={labelClass}>
          Etiqueta <span className="font-normal text-muted">(opcional)</span>
        </label>
        <select id="post-tag" name="tagId" defaultValue="" className={`${fieldClass} h-12`}>
          <option value="">Sin etiqueta</option>
          {tags.map((tag) => (
            <option key={tag.value} value={tag.value}>
              {tag.label}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="space-y-2">
        <legend className={labelClass}>
          Fotos{" "}
          <span className="font-normal text-muted">
            ({files.length} de {rules.maxPhotosPerPost}; se comprimen antes de subir)
          </span>
        </legend>
        {previews.length > 0 && (
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {previews.map((url, index) => (
              <li key={url} className="relative aspect-square overflow-hidden rounded-xl bg-surface">
                {/* * Vista previa local (blob:), no pasa por next/image: aún no existe en el servidor. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`Foto ${index + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  disabled={working}
                  onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                  aria-label={`Quitar la foto ${index + 1}`}
                  className="absolute top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-background/85 text-sm font-bold"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        {files.length < rules.maxPhotosPerPost && (
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border px-4 text-sm font-semibold transition hover:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-primary">
            Agregar fotos
            <input type="file" accept="image/*" multiple onChange={pick} disabled={working} className="sr-only" />
          </label>
        )}
      </fieldset>

      <div aria-live="polite" className="min-h-6">
        {status.status !== "idle" && (
          <p role={status.status === "error" ? "alert" : "status"} className={status.status === "error" ? "font-semibold" : "font-semibold text-primary"}>
            {status.message}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={working}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:active:scale-100 sm:w-auto"
      >
        {working ? "Publicando…" : "Publicar"}
      </button>
    </form>
  );
}
