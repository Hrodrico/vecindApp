"use server";

import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import {
  cancelVisitorPass,
  createVisitorPass,
  getEnabledFeatures,
  getPeople,
  getUnits,
  getVisitorPasses,
} from "@/lib/data";
import { dayLabel, formatMoment, localDate } from "@/lib/datetime";
import { moduleHrefs, VISITOR_PASSES_HREF } from "@/lib/navigation";
import { normalizePlate } from "@/lib/plate";
import { isUnitHolder } from "@/lib/residents";
import { can } from "@/lib/roles";
import { normalizeForeignId, normalizeRut } from "@/lib/rut";
import { getSession, getVisibleModules, type Session } from "@/lib/session";
import {
  findVisitorPass,
  parseVisitorPass,
  passName,
  passProblem,
  passStatus,
  type VisitorPassFields,
} from "@/lib/visitor-passes";
import type { ActionResult } from "@/components/ui/action-result";
import type { PassLookup, PassQuery } from "@/components/visitors/VisitorEntryForm";
import type { VisitorPassFormState } from "@/components/visitors/VisitorPassForm";
import { expectedPass } from "./view";

/**
 * * Acceso previo. Cada acción vuelve a validar la sesión, la sección encendida y quién puede: los titulares
 * * autorizan y anulan las de su vivienda activa; el personal solo las busca. Con Supabase, la base lo vuelve a exigir.
 */

const off = { status: "error" as const, message: "Las visitas autorizadas con QR están desactivadas." };
const forbidden = {
  status: "error" as const,
  message: "Solo el propietario, su cónyuge o el arrendatario autorizan visitas.",
};

async function passSession(): Promise<Session | null> {
  const [session, modules, features] = await Promise.all([getSession(), getVisibleModules(), getEnabledFeatures()]);
  return modules.visitors && features.visitorsPass ? session : null;
}

function changed() {
  for (const href of [VISITOR_PASSES_HREF, moduleHrefs.visitors]) revalidatePath(href);
  refresh();
}

export async function createVisitorPassAction(
  _prev: VisitorPassFormState,
  formData: FormData,
): Promise<VisitorPassFormState> {
  const session = await passSession();
  if (!session) return off;
  const { resident, unit } = session;
  if (!unit || !isUnitHolder(resident.relation)) return forbidden;
  const fields = Object.fromEntries(
    (
      [
        "firstName",
        "lastName",
        "rut",
        "foreignDocument",
        "plate",
        "foreignPlate",
        "phone",
        "visitOn",
        "skipCall",
      ] as const
    ).map((name) => [name, String(formData.get(name) ?? "")]),
  ) as VisitorPassFields;
  const today = localDate(new Date(), site.timeZone);
  const parsed = parseVisitorPass(fields, { unitId: unit.id, today, phone: site.visitors.phone });
  if (!parsed.ok) return { status: "error", message: "Revisa los campos marcados.", fieldErrors: parsed.fieldErrors };
  const result = await createVisitorPass(parsed.input, resident.id, today);
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: `Visita de ${passName(parsed.input)} autorizada: envíale su QR` };
}

export async function cancelVisitorPassAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await passSession();
  if (!session) return off;
  const { resident, unit } = session;
  if (!unit || !isUnitHolder(resident.relation)) return forbidden;
  const id = String(formData.get("id") ?? "");
  const [pass] = await getVisitorPasses({ id, unitId: unit.id });
  if (!pass) return { status: "error", message: "Esa autorización ya no existe. Recarga la página." };
  const result = await cancelVisitorPass(pass.id);
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: `Autorización de ${passName(pass)} anulada` };
}

/** La caseta busca una autorización de hoy por el QR, el documento o la patente de quien llega. */
export async function findVisitorPassAction(query: PassQuery): Promise<PassLookup> {
  const session = await passSession();
  if (!session || !can(session.resident.role, "visitors:manage")) return null;
  const now = new Date();
  const today = localDate(now, site.timeZone);
  const ready = async (pass: Parameters<typeof expectedPass>[0]): Promise<PassLookup> => {
    const [units, people] = await Promise.all([getUnits(), getPeople()]);
    return { ok: true, pass: expectedPass(pass, units, people) };
  };

  if ("id" in query) {
    const [pass] = await getVisitorPasses({ id: query.id });
    if (!pass)
      return {
        ok: false,
        message: "Ese QR no existe o ya se borró. Regístrala como cualquier visita y llama a la casa.",
      };
    const problem = passProblem(passStatus(pass, today), {
      day: dayLabel(pass.visitOn, today, site.locale).toLowerCase(),
      usedAt: pass.usedAt && formatMoment(new Date(pass.usedAt), now, site.locale, site.timeZone).toLowerCase(),
    });
    return problem ? { ok: false, message: problem } : ready(pass);
  }

  const passes = (await getVisitorPasses({ from: today, to: today })).filter(
    (pass) => passStatus(pass, today) === "today",
  );
  if ("plate" in query) {
    const plate = normalizePlate(query.plate) ?? normalizePlate(query.plate, { foreign: true });
    const pass = plate ? passes.find((p) => p.plate === plate) : undefined;
    return pass ? ready(pass) : null;
  }
  const identity =
    "rut" in query
      ? { rut: normalizeRut(query.rut) ?? undefined }
      : { foreignId: normalizeForeignId(query.foreignId) ?? undefined };
  const pass = findVisitorPass(passes, identity);
  return pass ? ready(pass) : null;
}
