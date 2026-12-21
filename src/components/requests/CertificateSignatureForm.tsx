"use client";

import Image from "next/image";
import { useActionState, useState, type ChangeEvent } from "react";
import type { CertificateSignature } from "@/types/content";
import { Alert } from "@/components/ui/Alert";
import { ActionForm } from "@/components/ui/ActionForm";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { FormMessage } from "@/components/ui/FormMessage";

type Props = {
  signature: CertificateSignature | null;
  /** Ancho máximo de la imagen y su peso: el navegador la achica antes de subirla. */
  maxWidth: number;
  maxBytes: number;
  /** Recibe `signature`: el PNG en base64. */
  saveAction: ResultAction;
  removeAction: ResultAction;
};

/**
 * La firma del representante legal que lleva el PDF. Se elige una foto o un escaneo (PNG o JPG), el navegador la
 * pasa a PNG y la achica, y se ve cómo quedará antes de guardarla.
 */
export function CertificateSignatureForm({ signature, maxWidth, maxBytes, saveAction, removeAction }: Props) {
  const [chosen, setChosen] = useState<CertificateSignature | null>(null);
  // * Guardada, vuelve a los botones de siempre; con un error, la imagen elegida sigue para reintentar.
  const [state, formAction, pending] = useActionState(async (previous: ActionResult, formData: FormData) => {
    const result = await saveAction(previous, formData);
    if (result.status === "success") setChosen(null);
    return result;
  }, idle);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const shown = chosen ?? signature;
  // * Quitada la firma, la confirmación se cierra: no queda nada que quitar.
  const confirming = confirmRemove && signature !== null;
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
              alt={chosen ? "Firma elegida, aún sin guardar" : "Firma guardada"}
              width={shown.width}
              height={shown.height}
              unoptimized
              className="h-auto max-h-28 w-auto max-w-full object-contain"
            />
          </div>
          <figcaption className="text-sm text-muted">
            {chosen ? "Así quedará en el PDF. Guárdala para usarla." : "Así sale en el PDF."}
          </figcaption>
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
          <input type="hidden" name="signature" value={chosen.pngBase64} />
          <FormMessage state={state} />
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="submit" disabled={pending} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
              {pending ? "Guardando…" : "Guardar firma"}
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
            <p className="font-semibold">¿Quitar la firma?</p>
            <p className="mt-0.5">Sin firma, los vecinos no pueden descargar el certificado en PDF.</p>
          </Alert>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ActionForm action={remove}>
              <button type="submit" className={`${buttonClass("danger", "md")} w-full sm:w-auto`}>
                Quitar firma
              </button>
            </ActionForm>
            <button
              type="button"
              onClick={() => setConfirmRemove(false)}
              className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}
            >
              Mantener firma
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <FormMessage state={state} />
          <div className="flex flex-col gap-3 sm:flex-row">
            {/* * El campo del navegador se ve distinto en cada uno y en su idioma: se elige con un botón de la app. */}
            <input
              id="signature-file"
              type="file"
              accept="image/png,image/jpeg"
              onChange={choose}
              aria-describedby="signature-hint"
              className="peer sr-only"
            />
            <label
              htmlFor="signature-file"
              className={`${buttonClass("secondary", "md")} w-full cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-primary sm:w-auto`}
            >
              {signature ? "Cambiar la firma" : "Elegir imagen de la firma"}
            </label>
            {signature && (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                className={`${buttonClass("danger", "md")} w-full sm:w-auto`}
              >
                Quitar firma
              </button>
            )}
          </div>
          <p id="signature-hint" className="text-xs text-muted">
            Una foto o un escaneo de la firma sobre papel blanco, recortada. Se guarda en la base de la app, nunca en un
            archivo aparte.
          </p>
        </div>
      )}
    </div>
  );
}

/** La imagen como PNG de hasta `maxWidth` px; si aún pesa de más, más chica. Null si no se puede leer. */
async function toPng(file: File, maxWidth: number, maxBytes: number): Promise<CertificateSignature | null> {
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
