"use client";

import { useState, type FormEvent } from "react";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import type { PhotoRules } from "@/types/site";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ActionResult, ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { useClose } from "@/components/ui/CloseOnSuccess";
import { FormMessage } from "@/components/ui/FormMessage";
import { notify } from "@/components/ui/notify";
import { PhotoPicker } from "@/components/ui/PhotoPicker";

type Props = {
  id: string;
  name: string;
  hasPhoto: boolean;
  rules: PhotoRules;
  /** Recibe `id` y `photo` (ya comprimida). */
  uploadAction: (formData: FormData) => Promise<ActionResult>;
  /** Recibe `id`. */
  removeAction: ResultAction;
};

type Status = ActionResult | { status: "working"; message: string };

/** La foto de un conserje, una sola: elegirla, cambiarla o quitarla. Se comprime en el equipo antes de subir. */
export function ConciergePhotoForm({ id, name, hasPhoto, rules, uploadAction, removeAction }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ status: "idle" });
  const close = useClose();
  const working = status.status === "working";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files[0]) return;
    setStatus({ status: "working", message: "Subiendo la foto…" });
    try {
      const upload = new FormData();
      upload.set("id", id);
      appendPhoto(upload, await compressPhoto(files[0], rules));
      const result = await uploadAction(upload);
      if (result.status === "error") throw new Error(result.message);
      setFiles([]);
      setStatus({ status: "idle" });
      if (result.status === "success") notify.success(result.message);
      close?.();
    } catch (error) {
      const message =
        error instanceof Error && error.message ? error.message : "No se pudo subir la foto. Inténtalo de nuevo.";
      setStatus({ status: "error", message });
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        De frente y con buena luz. Si la administración lo enciende, los vecinos la ven mientras {name} está de turno.
      </p>
      <form onSubmit={submit} className="space-y-3">
        <PhotoPicker
          files={files}
          onChange={(next) => {
            setFiles(next);
            setStatus({ status: "idle" });
          }}
          max={1}
          onOverflow={() => {}}
          disabled={working}
          label={hasPhoto ? "Elegir otra foto" : "Elegir foto"}
        />
        <FormMessage state={status} />
        {files.length > 0 && (
          <button type="submit" disabled={working} className={buttonClass("primary")}>
            {working ? "Subiendo…" : "Guardar foto"}
          </button>
        )}
      </form>
      {hasPhoto && files.length === 0 && (
        <ActionForm action={removeAction}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" className={buttonClass("danger", "sm")}>
            Quitar foto
          </button>
        </ActionForm>
      )}
    </div>
  );
}
