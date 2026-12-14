"use server";

import { refresh, revalidatePath } from "next/cache";
import { getRetentionSettings, setRetentionSettings } from "@/lib/data";
import { parseRetention, retentionChanges } from "@/lib/retention";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";

/** Plazos de conservación: la administración y el super administrador. */
export async function setRetentionAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "retention:manage"))
    return { status: "error", message: "Solo la administración cambia los plazos de conservación." };
  const parsed = parseRetention((key) => formData.get(key)?.toString() ?? null);
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const before = await getRetentionSettings();
  const changes = retentionChanges(before, parsed.settings);
  if (changes.length === 0) return { status: "success", message: "Sin cambios en los plazos" };
  const result = await setRetentionSettings(parsed.settings);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath("/administracion/plazos");
  refresh();
  return { status: "success", message: changes.length === 1 ? changes[0] : "Plazos guardados" };
}
