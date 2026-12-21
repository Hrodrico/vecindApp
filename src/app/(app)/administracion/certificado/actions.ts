"use server";

import { refresh, revalidatePath } from "next/cache";
import { setCertificateIssuer, setCertificateLogo, setCertificateSignature } from "@/lib/data";
import { parseCertificateIssuer, readCertificatePng } from "@/lib/certificates";
import { CERTIFICATE_ADMIN_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { CertificateImage } from "@/types/content";
import type { ActionResult } from "@/components/ui/action-result";

const NOT_ALLOWED: ActionResult = {
  status: "error",
  message: "Solo la administración cambia los datos del certificado.",
};

/** Datos de la empresa, del representante legal y de la comunidad, y cuántos días vale el certificado. */
export async function setCertificateIssuerAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "certificates:manage")) return NOT_ALLOWED;
  const parsed = parseCertificateIssuer((field) => formData.get(field)?.toString() ?? "");
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const result = await setCertificateIssuer(parsed.issuer);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(CERTIFICATE_ADMIN_HREF);
  refresh();
  return { status: "success", message: "Datos del certificado guardados" };
}

/** Lee la imagen que el navegador ya achicó y la valida por su contenido (formato y tamaño), no por lo que dice. */
function readImage(formData: FormData): CertificateImage | null {
  const base64 = formData.get("image")?.toString() ?? "";
  const bytes = Buffer.from(base64, "base64");
  const size = base64 ? readCertificatePng(new Uint8Array(bytes)) : null;
  return size && { pngBase64: bytes.toString("base64"), ...size };
}

/** Guarda o quita (null) una imagen del PDF con el permiso de la administración y vuelve a armar la página. */
async function saveImage(
  save: typeof setCertificateSignature,
  image: CertificateImage | null,
  message: string,
): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "certificates:manage")) return NOT_ALLOWED;
  const result = await save(image);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(CERTIFICATE_ADMIN_HREF);
  refresh();
  return { status: "success", message };
}

const INVALID_IMAGE = (what: string): ActionResult => ({
  status: "error",
  message: `Elige una imagen ${what} en PNG o JPG, de menos de 300 KB.`,
});

/** La firma del representante legal: sin ella el PDF no se emite. */
export async function setCertificateSignatureAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const image = readImage(formData);
  if (!image) return INVALID_IMAGE("de la firma");
  return saveImage(setCertificateSignature, image, "Firma guardada");
}

export async function removeCertificateSignatureAction(): Promise<ActionResult> {
  return saveImage(setCertificateSignature, null, "Firma quitada: el PDF no se emite sin ella");
}

/** El logo de la administración: opcional, va arriba a la derecha del PDF. */
export async function setCertificateLogoAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const image = readImage(formData);
  if (!image) return INVALID_IMAGE("del logo");
  return saveImage(setCertificateLogo, image, "Logo guardado");
}

export async function removeCertificateLogoAction(): Promise<ActionResult> {
  return saveImage(setCertificateLogo, null, "Logo quitado");
}
