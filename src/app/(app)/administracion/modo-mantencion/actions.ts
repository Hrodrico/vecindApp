"use server";

import { revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import { cancelDowntime, endDowntime, scheduleDowntime, startDowntime } from "@/lib/data";
import { parseDowntime, parseReason, type DowntimeField } from "@/lib/downtime";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";

const notAllowed: ActionResult = { status: "error", message: "Solo el super administrador maneja el modo mantención." };

async function allowed(): Promise<boolean> {
  const { resident } = await getSession();
  return can(resident, "downtime:manage");
}

/** El aviso de arriba y la página cambian para todos: se revalida el layout, no solo esta página. */
function done(message: string): ActionResult {
  revalidatePath("/", "layout");
  return { status: "success", message };
}

export async function scheduleDowntimeAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return notAllowed;
  const parsed = parseDowntime(
    (field: DowntimeField) => formData.get(field)?.toString() ?? "",
    new Date(),
    site.timeZone,
  );
  if (!parsed.ok) return { status: "error", message: Object.values(parsed.errors).join(" ") };
  const result = await scheduleDowntime(parsed.input);
  return result.ok ? done("Mantención programada y avisada") : { status: "error", message: result.message };
}

export async function startDowntimeAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return notAllowed;
  const parsed = parseReason(formData.get("reason")?.toString() ?? "");
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const result = await startDowntime(parsed.reason);
  return result.ok ? done("Modo mantención encendido") : { status: "error", message: result.message };
}

export async function endDowntimeAction(): Promise<ActionResult> {
  if (!(await allowed())) return notAllowed;
  const result = await endDowntime();
  return result.ok ? done("Modo mantención apagado") : { status: "error", message: result.message };
}

export async function cancelDowntimeAction(): Promise<ActionResult> {
  if (!(await allowed())) return notAllowed;
  const result = await cancelDowntime();
  return result.ok ? done("Mantención cancelada") : { status: "error", message: result.message };
}
