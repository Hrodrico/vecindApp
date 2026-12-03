"use server";

import { refresh } from "next/cache";
import { normalizeEmail } from "@/lib/contact";
import { setCommitteeEmail } from "@/lib/data";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";

/** Guarda el correo compartido del comité (copia de las solicitudes). Vacío lo borra. */
export async function setCommitteeEmailAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident.role, "modules:manage"))
    return { status: "error", message: "Tu perfil no puede cambiar el correo del comité." };
  const raw = String(formData.get("email") ?? "").trim();
  const email = raw ? normalizeEmail(raw) : null;
  if (raw && !email) return { status: "error", message: "Revisa el correo: no parece válido." };

  const result = await setCommitteeEmail(email);
  if (!result.ok) return { status: "error", message: result.message };
  refresh();
  return {
    status: "success",
    message: email ? `Correo del comité guardado: ${email}.` : "Correo del comité borrado.",
  };
}
