"use client";

import Image from "next/image";
import { useActionState, useId, useState, type ChangeEvent } from "react";
import type { CertificateImage } from "@/types/content";
import { Alert } from "@/components/ui/Alert";
import { ActionForm } from "@/components/ui/ActionForm";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { FormMessage } from "@/components/ui/FormMessage";

/** Los textos de cada imagen: la firma y el logo dicen lo mismo con su nombre y su género. */
export type CertificateImageTexts = {
  /** "Elegir imagen de la firma". */
  choose: string;
  /** "Cambiar la firma". */
  change: string;
  /** "Guardar firma". */
  save: string;
  /** "Quitar firma". */
  remove: string;
  /** "Mantener firma". */
  keep: string;
  /** "¿Quitar la firma?" y lo que pasa sin ella. */
  removeQuestion: string;
  removeDetail: string;
  /** Nombre accesible de la imagen: "Firma guardada" y "Firma elegida, aún sin guardar". */
  savedAlt: string;
  chosenAlt: string;
  /** "Así quedará en el PDF. Guárdala para usarla." */
  chosenCaption: string;
  hint: string;
};

type Props = {
  image: CertificateImage | null;
  texts: CertificateImageTexts;
  /** Ancho máximo de la imagen y su peso: el navegador la achica antes de subirla. */
  maxWidth: number;
  maxBytes: number;
  /** Recibe `image`: el PNG en base64. */
  saveAction: ResultAction;
  removeAction: ResultAction;
};

/**
 * Una imagen que lleva el PDF del certificado (la firma del representante legal o el logo de la administración).
 * Se elige una foto o un escaneo (PNG o JPG), el navegador la pasa a PNG y la achica, y se ve cómo quedará antes
 * de guardarla.
 */
export function CertificateImageForm({ image, texts, maxWidth, maxBytes, saveAction, removeAction }: Props) {
  const fileId = useId();
  const [chosen, setChosen] = useState<CertificateImage | null>(null);
  // * Guardada, vuelve a los botones de siempre; con un error, la imagen elegida sigue para reintentar.
  const [state, formAction, pending] = useActionState(async (previous: ActionResult, formData: FormData) => {
    const result = await saveAction(previous, formData);
    if (result.status === "success") setChosen(null);
    return result;
  }, idle);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const shown = chosen ?? image;
  // * Quitada la imagen, la confirmación se cierra: no queda nada que quitar.
  const confirming = confirmRemove && image !== null;
  async function remove(previous: ActionResult, formData: FormData) {
    const result = await removeAction(previous, formData);
    if (result.status === "success") setConfirmRemove(false);
    return result;
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setError(null);
    setChosen(null);
    if (!file) return;
    const png = await toPng(file, maxWidth, maxBytes);
    if (png) setChosen(png);
    else setError("No se pudo leer la imagen o pesa demasiado. Prueba con una foto o un escaneo en PNG o JPG.");
  }

  return (
    <div className="space-y-4">
      {shown ? (
        <figure className="space-y-2">
          {/* ! Fondo blanco en ambos temas, como el papel del PDF: una firma con fondo transparente no se vería en oscuro. */}
          <div className="flex justify-center rounded-2xl border border-border bg-white p-4">
            <Image
              src={`data:image/png;base64,${shown.pngBase64}`}
              alt={chosen ? texts.chosenAlt : texts.savedAlt}
              width={shown.width}
              height={shown.height}
              unoptimized
              className="h-auto max-h-28 w-auto max-w-full object-contain"
            />
          </div>
          <figcaption className="text-sm text-muted">{chosen ? texts.chosenCaption : "Así sale en el PDF."}</figcaption>
        </figure>
      ) : null}

      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}

      {chosen ? (
        // * Con una imagen elegida, solo se guarda o se descarta: lo demás espera.
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="image" value={chosen.pngBase64} />
          <FormMessage state={state} />
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="submit" disabled={pending} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
              {pending ? "Guardando…" : texts.save}
            </button>
            <button
              type="button"
              onClick={() => setChosen(null)}
              className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : confirming ? (
        <div className="space-y-3 rounded-2xl bg-background p-4">
          <Alert severity="warning">
            <p className="font-semibold">{texts.removeQuestion}</p>
            <p className="mt-0.5">{texts.removeDetail}</p>
          </Alert>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ActionForm action={remove}>
              <button type="submit" className={`${buttonClass("danger", "md")} w-full sm:w-auto`}>
                {texts.remove}
              </button>
            </ActionForm>
            <button
              type="button"
              onClick={() => setConfirmRemove(false)}
              className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}
            >
              {texts.keep}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <FormMessage state={state} />
          <div className="flex flex-col gap-3 sm:flex-row">
            {/* * El campo del navegador se ve distinto en cada uno y en su idioma: se elige con un botón de la app. */}
            <input
              id={fileId}
              type="file"
              accept="image/png,image/jpeg"
              onChange={choose}
              aria-describedby={`${fileId}-hint`}
              className="peer sr-only"
            />
            <label
              htmlFor={fileId}
              className={`${buttonClass("secondary", "md")} w-full cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-primary sm:w-auto`}
            >
              {image ? texts.change : texts.choose}
            </label>
            {image && (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                className={`${buttonClass("danger", "md")} w-full sm:w-auto`}
              >
                {texts.remove}
              </button>
            )}
          </div>
          <p id={`${fileId}-hint`} className="text-xs text-muted">
            {texts.hint}
          </p>
        </div>
      )}
    </div>
  );
}

/** La imagen como PNG de hasta `maxWidth` px; si aún pesa de más, más chica. Null si no se puede leer. */
async function toPng(file: File, maxWidth: number, maxBytes: number): Promise<CertificateImage | null> {
  try {
    const bitmap = await createImageBitmap(file);
    let width = Math.min(bitmap.width, maxWidth);
    while (width >= 120) {
      const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob && blob.size <= maxBytes) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return { pngBase64: btoa(binary), width, height };
      }
      width = Math.round(width * 0.75);
    }
    return null;
  } catch {
    return null;
  }
}
