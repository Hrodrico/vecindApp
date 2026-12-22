"use client";

import Image from "next/image";
import { useId, useState, type ChangeEvent } from "react";
import type { CertificateImage } from "@/types/content";
import { buttonClass } from "@/components/ui/button-styles";

/** Los textos de cada imagen: la firma y el logo dicen lo mismo con su nombre y su género. */
export type CertificateImageTexts = {
  /** "Firma del representante legal". */
  legend: string;
  /** "Elegir imagen de la firma". */
  choose: string;
  /** "Cambiar la firma". */
  change: string;
  /** "Quitar logo"; sin él, la imagen no se quita (la firma es obligatoria). */
  remove?: string;
  /** "El logo se quitará al guardar." */
  removed?: string;
  /** Nombre accesible de la imagen: "Firma guardada" y "Firma elegida, aún sin guardar". */
  savedAlt: string;
  chosenAlt: string;
  /** "Así quedará en el PDF: se guarda con el resto de los datos." */
  chosenCaption: string;
  hint: string;
};

/** Lo que se hará con la imagen al guardar el formulario: dejarla, cambiarla o quitarla. */
export type CertificateImageChange =
  { kind: "keep" } | { kind: "replace"; image: CertificateImage } | { kind: "remove" };

type Props = {
  /** La imagen guardada. */
  image: CertificateImage | null;
  change: CertificateImageChange;
  onChange: (change: CertificateImageChange) => void;
  texts: CertificateImageTexts;
  /** Ancho máximo de la imagen y su peso: el navegador la achica antes de guardarla. */
  maxWidth: number;
  maxBytes: number;
  /** El error de esta imagen al guardar (ej: falta la firma). */
  error?: string;
};

/**
 * Una imagen del PDF del certificado (la firma del representante legal o el logo de la administración) dentro del
 * formulario de los datos: se elige una foto o un escaneo (PNG o JPG), el navegador la pasa a PNG y la achica, y se
 * ve cómo quedará. No guarda nada: lo hace el botón del formulario, con el resto de los datos.
 */
export function CertificateImageField({ image, change, onChange, texts, maxWidth, maxBytes, error }: Props) {
  const fileId = useId();
  const [readError, setReadError] = useState<string | null>(null);
  const chosen = change.kind === "replace" ? change.image : null;
  const shown = change.kind === "remove" ? null : (chosen ?? image);
  const message = readError ?? error;

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // * Se vacía para que elegir otra vez el mismo archivo vuelva a avisar.
    event.target.value = "";
    setReadError(null);
    if (!file) return;
    const png = await toPng(file, maxWidth, maxBytes);
    if (png) onChange({ kind: "replace", image: png });
    else setReadError("No se pudo leer la imagen o pesa demasiado. Prueba con una foto o un escaneo en PNG o JPG.");
  }

  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 font-semibold">{texts.legend}</legend>
      {shown && (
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
      )}
      {change.kind === "remove" && texts.removed && <p className="text-sm text-muted">{texts.removed}</p>}

      <div className="flex flex-col gap-3 sm:flex-row">
        {/* * El campo del navegador se ve distinto en cada uno y en su idioma: se elige con un botón de la app. */}
        <input
          id={fileId}
          type="file"
          accept="image/png,image/jpeg"
          onChange={choose}
          aria-describedby={`${fileId}-hint`}
          aria-invalid={message ? true : undefined}
          className="peer sr-only"
        />
        <label
          htmlFor={fileId}
          className={`${buttonClass("secondary", "md")} w-full cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-primary sm:w-auto`}
        >
          {shown ? texts.change : texts.choose}
        </label>
        {change.kind !== "keep" ? (
          // * Lo elegido o lo quitado aún no se guarda: se puede volver a lo de antes.
          <button
            type="button"
            onClick={() => onChange({ kind: "keep" })}
            className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}
          >
            {change.kind === "remove" ? "Deshacer" : "Descartar"}
          </button>
        ) : (
          image &&
          texts.remove && (
            <button
              type="button"
              onClick={() => onChange({ kind: "remove" })}
              className={`${buttonClass("danger", "md")} w-full sm:w-auto`}
            >
              {texts.remove}
            </button>
          )
        )}
      </div>
      {message && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {message}
        </p>
      )}
      <p id={`${fileId}-hint`} className="text-xs text-muted">
        {texts.hint}
      </p>
    </fieldset>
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
