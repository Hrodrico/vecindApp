"use server";

import { refresh, revalidatePath } from "next/cache";
import { getCertificateSignature, setCertificateIssuer, setCertificateLogo, setCertificateSignature } from "@/lib/data";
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

/**
 * Lee una imagen que el navegador ya achicó y la valida por su contenido (formato y tamaño), no por lo que dice.
 * Undefined si no viene; null si viene pero no sirve.
 */
function readImage(formData: FormData, field: string): CertificateImage | null | undefined {
  const base64 = formData.get(field)?.toString() ?? "";
  if (!base64) return undefined;
  const bytes = Buffer.from(base64, "base64");
  const size = readCertificatePng(new Uint8Array(bytes));
  return size && { pngBase64: bytes.toString("base64"), ...size };
}

const invalidImage = (what: string): ActionResult => ({
  status: "error",
  message: `Elige una imagen ${what} en PNG o JPG, de menos de 300 KB.`,
});

/**
 * Todos los datos del PDF de una vez: la empresa, su representante legal y la comunidad, la vigencia, la firma
 * (obligatoria) y el logo de la administración (opcional). Se revisa todo antes de guardar nada.
 */
export async function saveCertificateSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "certificates:manage")) return NOT_ALLOWED;
  const parsed = parseCertificateIssuer((field) => formData.get(field)?.toString() ?? "");
  if (!parsed.ok) return { status: "error", message: parsed.message };

  const signature = readImage(formData, "signature");
  if (signature === null) return invalidImage("de la firma");
  if (signature === undefined && !(await getCertificateSignature())) {
    return { status: "error", message: "Falta la firma del representante legal: sin ella el PDF no se emite." };
  }
  const logoMode = formData.get("logoMode")?.toString() ?? "keep";
  const logo = logoMode === "replace" ? readImage(formData, "logo") : undefined;
  if (logoMode === "replace" && !logo) return invalidImage("del logo");

  const steps = [
    () => setCertificateIssuer(parsed.issuer),
    ...(signature ? [() => setCertificateSignature(signature)] : []),
    ...(logo ? [() => setCertificateLogo(logo)] : []),
    ...(logoMode === "remove" ? [() => setCertificateLogo(null)] : []),
  ];
  for (const step of steps) {
    const result = await step();
    if (!result.ok) return { status: "error", message: result.message };
  }
  revalidatePath(CERTIFICATE_ADMIN_HREF);
  refresh();
  return { status: "success", message: "Datos del certificado guardados" };
}
