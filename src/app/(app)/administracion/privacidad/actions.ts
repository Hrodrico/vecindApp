"use server";

import { refresh, revalidatePath } from "next/cache";
import { setPrivacyContact } from "@/lib/data";
import { parsePrivacyContact } from "@/lib/privacy";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import { PRIVACY_ADMIN_HREF } from "./view";

/** Responsable de los datos y correo de contacto del aviso: la administración y el super administrador. */
export async function setPrivacyContactAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "retention:manage"))
    return { status: "error", message: "Solo la administración cambia el aviso de privacidad." };
  const parsed = parsePrivacyContact({
    controllerName: formData.get("controllerName")?.toString() ?? "",
    contactEmail: formData.get("contactEmail")?.toString() ?? "",
  });
  if (!parsed.ok) return { status: "error", message: Object.values(parsed.errors).join(" ") };
  const result = await setPrivacyContact(parsed.contact);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(PRIVACY_ADMIN_HREF);
  refresh();
  return { status: "success", message: "Responsable de los datos guardado" };
}
