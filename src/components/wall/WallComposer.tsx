"use client";

import { useState, type FormEvent } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import type { WallRules } from "@/types/site";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import type { FormState } from "./types";
import { FormMessage } from "@/components/ui/FormMessage";
import { TextField } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";

type Option = { value: string; label: string };

type Props = {
  /** Etiquetas activas. */
  tags: Option[];
  rules: WallRules;
  maxTitle: number;
  maxBody: number;
  /** Paso 1: valida el texto y crea el borrador; devuelve su id. */
  startAction: (fields: {
    title: string;
    body: string;
    tagId: string;
    photoCount: number;
    /** Al publicarla, llega una notificación a todo el condominio, salvo que se marque "No avisar a todos". */
    notify: boolean;
  }) => Promise<FormState & { postId?: string }>;
  /** Paso 2: recibe `postId`, `sortOrder` y `photo` (ya comprimida). */
  uploadAction: (formData: FormData) => Promise<FormState>;
  /** Paso 3: publica el borrador. */
  publishAction: (postId: string) => Promise<FormState>;
  /** Si algo falla, descarta el borrador. */
  discardAction: (postId: string) => Promise<void>;
};

type Status = FormState | { status: "working"; message: string };

const fieldClass = "w-full rounded-xl border border-control bg-background px-3 text-base";
const labelClass = "mb-1 block text-sm font-semibold";

/**
 * Nueva publicación del muro. Las fotos se comprimen en el celular (tamaño y peso de la config)
 * y se suben de a una; el servidor las vuelve a validar. Requiere JavaScript.
 */
export function WallComposer({
  tags,
  rules,
  maxTitle,
  maxBody,
  startAction,
  uploadAction,
  publishAction,
  discardAction,
}: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const [formKey, setFormKey] = useState(0);
  const working = status.status === "working";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {
      title: String(data.get("title") ?? ""),
      body: String(data.get("body") ?? ""),
      tagId: String(data.get("tagId") ?? ""),
      photoCount: files.length,
      // * Por defecto avisa a todos; la casilla es para no avisar (algo menor, como fotos de un evento).
      notify: data.get("silent") !== "on",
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
        appendPhoto(upload, photo);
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
    <form onSubmit={submit} className="space-y-4">
      {/* * Al publicar se vacían solo los campos: el mensaje sigue, y es el que cierra el panel. */}
      <div key={formKey} className="space-y-4">
        {/* * Título y etiqueta en una fila en computador: la etiqueta es corta y opcional. */}
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField
            id="post-title"
            name="title"
            label="Título"
            required
            maxLength={maxTitle}
            clearLabel="Borrar el título"
          />
          <div>
            <label htmlFor="post-tag" className={labelClass}>
              Etiqueta <span className="font-normal text-muted">(opcional)</span>
            </label>
            <Select id="post-tag" name="tagId" defaultValue="" className={`${fieldClass} h-12`}>
              <option value="">Sin etiqueta</option>
              {tags.map((tag) => (
                <option key={tag.value} value={tag.value}>
                  {tag.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <RichTextEditor
          id="post-body"
          name="body"
          rows={4}
          maxLength={maxBody}
          label={
            <>
              Texto <span className="font-normal text-muted">(opcional)</span>
            </>
          }
        />
        <fieldset className="space-y-2">
          <legend className={labelClass}>
            Fotos{" "}
            <span className="font-normal text-muted">
              ({files.length} de {rules.maxPhotosPerPost}; se comprimen antes de subir)
            </span>
          </legend>
          <PhotoPicker
            files={files}
            onChange={setFiles}
            max={rules.maxPhotosPerPost}
            onOverflow={() =>
              setStatus({
                status: "error",
                message: `Puedes subir hasta ${rules.maxPhotosPerPost} fotos por publicación.`,
              })
            }
            disabled={working}
          />
        </fieldset>

        <label className="flex min-h-11 w-fit cursor-pointer items-start gap-2 text-sm">
          <input type="checkbox" name="silent" className="mt-0.5 h-5 w-5 shrink-0 accent-primary" />
          <span>
            <span className="font-semibold">No avisar a todos</span>
            <span className="block text-muted">
              Al publicar, llega una notificación a todo el condominio. Márcala para algo menor, como fotos de un
              evento.
            </span>
          </span>
        </label>
      </div>

      <FormMessage state={status} reserveSpace />

      <button
        type="submit"
        disabled={working}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {working ? "Publicando…" : "Publicar"}
      </button>
    </form>
  );
}
