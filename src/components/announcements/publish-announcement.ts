import type { AnnouncementErrors, AnnouncementFields } from "@/lib/announcements";
import { appendPhoto, compressPhoto } from "@/lib/image-compress";
import type { AnnouncementRules } from "@/types/site";
import type { AnnouncementFormState } from "./types";

export type AnnouncementDraft = AnnouncementFields & {
  kind: string;
  audience: string;
  unitIds: string[];
  push: boolean;
  photoCount: number;
};

/** Las Server Actions de cada paso; las fotos y el documento van en pedidos aparte, por su tamaño. */
export type PublishActions = {
  /** Paso 1: valida y crea el borrador; devuelve su id. */
  startAction: (draft: AnnouncementDraft) => Promise<AnnouncementFormState & { id?: string }>;
  /** Paso 2, por cada foto ya comprimida: recibe `id`, `sortOrder` y `photo`. */
  uploadAction: (formData: FormData) => Promise<AnnouncementFormState>;
  /** Paso 3, si hay documento: recibe `id` y `document`. */
  documentAction: (formData: FormData) => Promise<AnnouncementFormState>;
  /** Paso 4: lo publica y avisa a quienes les llega. */
  publishAction: (id: string) => Promise<AnnouncementFormState>;
  /** Si algo falla, descarta el borrador. */
  discardAction: (id: string) => Promise<void>;
};

type PublishInput = {
  draft: Omit<AnnouncementDraft, "photoCount">;
  files: File[];
  pdf: File | null;
  rules: AnnouncementRules;
  actions: PublishActions;
  /** En qué va, para mostrarlo mientras se publica. */
  onStep: (message: string) => void;
};

type PublishResult =
  { ok: true; id: string; message: string } | { ok: false; message: string; fieldErrors?: AnnouncementErrors };

/** Publica un aviso paso a paso; si algo falla después de crear el borrador, lo descarta. */
export async function publishAnnouncement({
  draft,
  files,
  pdf,
  rules,
  actions,
  onStep,
}: PublishInput): Promise<PublishResult> {
  const { startAction, uploadAction, documentAction, publishAction, discardAction } = actions;
  let id: string | undefined;
  try {
    // * Primero se comprimen todas: si una foto no sirve, no se crea nada.
    const photos = [];
    for (const [index, file] of files.entries()) {
      onStep(`Comprimiendo foto ${index + 1} de ${files.length}…`);
      photos.push(await compressPhoto(file, rules));
    }
    onStep("Guardando…");
    const started = await startAction({ ...draft, photoCount: files.length });
    if (started.status !== "success" || !started.id)
      return started.status === "error"
        ? { ok: false, message: started.message, fieldErrors: started.fieldErrors }
        : { ok: false, message: "No se pudo publicar." };
    id = started.id;
    const send = async (action: (data: FormData) => Promise<AnnouncementFormState>, data: FormData) => {
      const sent = await action(data);
      if (sent.status === "error") throw new Error(sent.message);
    };
    for (const [index, photo] of photos.entries()) {
      onStep(`Subiendo foto ${index + 1} de ${photos.length}…`);
      const upload = new FormData();
      upload.set("id", id);
      upload.set("sortOrder", String(index));
      appendPhoto(upload, photo);
      await send(uploadAction, upload);
    }
    if (pdf) {
      onStep("Subiendo el documento…");
      const upload = new FormData();
      upload.set("id", id);
      upload.set("document", pdf);
      await send(documentAction, upload);
    }
    onStep("Publicando…");
    const published = await publishAction(id);
    if (published.status !== "success")
      throw new Error(published.status === "error" ? published.message : "No se pudo publicar.");
    return { ok: true, id, message: published.message };
  } catch (error) {
    if (id) await discardAction(id).catch(() => undefined);
    return {
      ok: false,
      message: error instanceof Error && error.message ? error.message : "No se pudo publicar. Inténtalo de nuevo.",
    };
  }
}
