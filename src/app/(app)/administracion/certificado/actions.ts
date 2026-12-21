"use server";

import { refresh, revalidatePath } from "next/cache";
import { setCertificateIssuer, setCertificateSignature } from "@/lib/data";
import { parseCertificateIssuer, readSignaturePng } from "@/lib/certificates";
import { CERTIFICATE_ADMIN_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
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

/**
 * La firma del representante legal: un PNG que el navegador ya achicó. Se valida por su contenido (formato y
 * tamaño), nunca por lo que dice el navegador.
 */
export async function setCertificateSignatureAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "certificates:manage")) return NOT_ALLOWED;
  const base64 = formData.get("signature")?.toString() ?? "";
  const bytes = Buffer.from(base64, "base64");
  const size = base64 ? readSignaturePng(new Uint8Array(bytes)) : null;
  if (!size) return { status: "error", message: "Elige una imagen de la firma en PNG o JPG, de menos de 300 KB." };
  const result = await setCertificateSignature({ pngBase64: bytes.toString("base64"), ...size });
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(CERTIFICATE_ADMIN_HREF);
  refresh();
  return { status: "success", message: "Firma guardada" };
}

export async function removeCertificateSignatureAction(): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "certificates:manage")) return NOT_ALLOWED;
  const result = await setCertificateSignature(null);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(CERTIFICATE_ADMIN_HREF);
  refresh();
  return { status: "success", message: "Firma quitada: el PDF no se emite sin ella" };
}
