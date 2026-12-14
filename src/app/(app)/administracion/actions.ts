"use server";

import { refresh, revalidatePath } from "next/cache";
import { normalizeEmail } from "@/lib/contact";
import { getPeople, setCommitteeEmail, setCommitteeResponsible, setPlanToggle } from "@/lib/data";
import { isContractedToggle, isPlanKey } from "@/lib/features";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { site } from "@/lib/site";
import { toggleLabel } from "./toggles";
import type { ActionResult } from "@/components/ui/action-result";

/** Guarda el correo compartido del comité (copia de las solicitudes). Vacío lo borra. */
export async function setCommitteeEmailAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "modules:manage"))
    return { status: "error", message: "Tu perfil no puede cambiar el correo del comité." };
  const raw = String(formData.get("email") ?? "").trim();
  const email = raw ? normalizeEmail(raw) : null;
  if (raw && !email) return { status: "error", message: "Revisa el correo: no parece válido." };

  const result = await setCommitteeEmail(email);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath("/administracion");
  refresh();
  return {
    status: "success",
    message: email ? `Correo del comité guardado: ${email}.` : "Correo del comité borrado.",
  };
}

/** Marca o quita a un integrante del comité como responsable: solo a ellos les valen los permisos del comité. */
export async function setCommitteeResponsibleAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "committee:manage"))
    return { status: "error", message: "Solo la administración elige a los responsables del comité." };
  const personId = String(formData.get("key") ?? "");
  const responsible = formData.get("enabled") === "true";
  const person = (await getPeople()).find((p) => p.id === personId && p.active && p.role === "committee");
  if (!person) return { status: "error", message: "Esa persona no es del comité." };
  const result = await setCommitteeResponsible(personId, responsible);
  if (!result.ok) return { status: "error", message: result.message };
  // ! revalidatePath además de refresh(): al llegar por un enlace, refresh() solo no vuelve a leer los datos.
  revalidatePath("/administracion", "layout");
  refresh();
  return {
    status: "success",
    message: responsible ? `${person.name} es responsable.` : `${person.name} ya no es responsable.`,
  };
}

/** Contrata o quita un módulo o sección. Solo el super administrador. */
export async function setPlanToggleAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "plan:manage"))
    return { status: "error", message: "Solo el super administrador cambia los módulos contratados." };
  const key = String(formData.get("key") ?? "");
  if (!isPlanKey(key) || !isContractedToggle(site, key))
    return { status: "error", message: "Ese módulo no existe en esta app." };
  const included = formData.get("enabled") === "true";
  await setPlanToggle(key, included);
  // * Cambia también la navegación de todos, no solo esta página.
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: included ? `${toggleLabel(key)}: contratado, falta encenderlo.` : `${toggleLabel(key)}: quitado del plan.`,
  };
}
