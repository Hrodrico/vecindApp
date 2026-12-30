"use server";

import { refresh, revalidatePath } from "next/cache";
import { after } from "next/server";
import { site } from "@/lib/site";
import {
  closeWorkPermit,
  createWorkPermit,
  extendWorkPermit,
  getAdministrationEmails,
  getBusySlots,
  getEnabledFeatures,
  getParkingReservations,
  getParkingRules,
  getLivingPeople,
  getUnits,
  getWorkPermits,
} from "@/lib/data";
import { dayLabel, localDate } from "@/lib/datetime";
import { sendEmail } from "@/lib/email";
import { moduleHrefs, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { workPermitChangedEmail, workPermitRequestedEmail, type WorkPermitChange } from "@/lib/notifications";
import { currentForUnit } from "@/lib/parking";
import { formatPlate } from "@/lib/plate";
import { isUnitHolder } from "@/lib/residents";
import { can } from "@/lib/roles";
import { getSession, getVisibleModules } from "@/lib/session";
import {
  MAX_PERMIT_REASON,
  parseWorkPermit,
  permitActive,
  permitExtensionDays,
  permitMessages,
  permitPauseEnd,
  permitScheduleLabels,
  permitStartDays,
  type WorkPermitFields,
} from "@/lib/work-permits";
import type { ActionResult } from "@/components/ui/action-result";
import type { WorkPermitFormState } from "@/components/parking/WorkPermitForm";
import type { WorkPermit, WorkPermitInput } from "@/types/content";
import { fullDay, ownPermitSpots, spotLabel, unitLimitMessage } from "./view";

/**
 * * Permiso por obra. Cada acción vuelve a validar la sesión y quién puede: un titular registra y termina el de su
 * * vivienda activa; la administración da, extiende y anula el de cualquiera. Con Supabase, la base lo vuelve a exigir.
 */

const error = (message: string) => ({ status: "error" as const, message });

async function permitSession() {
  const [session, modules] = await Promise.all([getSession(), getVisibleModules()]);
  const isAdministration = can(session.resident, "parking:work-permits");
  return {
    enabled: modules.parking,
    unit: session.unit,
    isAdministration,
    /** Titular de la vivienda activa. */
    isHolder: session.unit !== null && isUnitHolder(session.resident.relation),
    personId: session.resident.id,
  };
}

function changed() {
  for (const href of [moduleHrefs.parking, PARKING_OCCUPANCY_HREF, "/"]) revalidatePath(href);
  refresh();
}

export async function createWorkPermitAction(
  _prev: WorkPermitFormState,
  formData: FormData,
): Promise<WorkPermitFormState> {
  const { enabled, unit, isAdministration, isHolder, personId } = await permitSession();
  if (!enabled || !(await getEnabledFeatures()).parkingWorkPermit)
    return error("Los permisos por obra están desactivados por la administración.");
  const fields = Object.fromEntries(
    (
      [
        "unitId",
        "description",
        "startsOn",
        "endsOn",
        "schedule",
        "plate",
        "foreignPlate",
        "spotId",
        "authorized",
      ] as const
    ).map((name) => [name, String(formData.get(name) ?? "")]),
  ) as WorkPermitFields;
  const ownUnit = isHolder && fields.unitId === unit?.id;
  if (!ownUnit && !isAdministration)
    return error("Solo el propietario, su cónyuge o el arrendatario registran un permiso por obra.");
  const target = (await getUnits()).find((item) => item.id === fields.unitId);
  if (fields.unitId && !target) return error("Esa vivienda ya no existe. Recarga la página.");

  const now = new Date();
  const today = localDate(now, site.timeZone);
  const pauseEnd = isAdministration
    ? null
    : permitPauseEnd(await getWorkPermits({ unitId: fields.unitId }), site.timeZone);
  const startDays = permitStartDays(today, pauseEnd);
  if (!startDays.length) return error(permitMessages.pause);
  const parsed = parseWorkPermit(fields, {
    startDays,
    spots: isAdministration ? site.parking.spots : ownPermitSpots(),
    busy: await getBusySlots(now),
    now,
    timeZone: site.timeZone,
    needsAuthorization: !isAdministration,
  });
  if (!parsed.ok) return { ...error("Revisa los campos marcados."), fieldErrors: parsed.fieldErrors };

  const { input } = parsed;
  // * Cuenta como una de las reservas vigentes de la vivienda.
  if (!isAdministration) {
    const [mine, { maxActivePerUnit }] = await Promise.all([
      getParkingReservations({ from: now, unitId: input.unitId }),
      getParkingRules(),
    ]);
    if (currentForUnit(mine, input.unitId, now).length >= maxActivePerUnit)
      return error(unitLimitMessage(maxActivePerUnit));
  }
  const result = await createWorkPermit(input, { personId, isHolder: ownUnit, isAdministration }, now);
  if (!result.ok) return error(result.message);
  changed();
  const spot = spotLabel(input.spotId);
  if (ownUnit) {
    if (!isAdministration) await emailAdministration(input, target?.label ?? input.unitId);
    return { status: "success", message: `Permiso por obra registrado: ${spot}` };
  }
  await emailHolders(input.unitId, { kind: "granted", from: fullDay(input.startsOn), to: fullDay(input.endsOn) }, spot);
  return { status: "success", message: `Permiso por obra para ${target?.label}: ${spot}` };
}

/** Un titular termina el de su vivienda antes de tiempo. */
export async function endWorkPermitAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const actor = await permitSession();
  if (!actor.unit || !actor.isHolder)
    return error("Solo el propietario, su cónyuge o el arrendatario terminan el permiso.");
  const now = new Date();
  const permit = await findPermit(formData, now, actor.unit.id);
  if (!permit) return error(permitMessages.ended);
  const result = await closeWorkPermit(permit.id, undefined, actor, now);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: `Permiso terminado: ${spotLabel(permit.spotId)} quedó libre` };
}

/** La administración lo anula, con un motivo que le llega a la vivienda. */
export async function cancelWorkPermitAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const actor = await permitSession();
  if (!actor.isAdministration) return error("Solo la administración anula un permiso por obra.");
  const reason = String(formData.get("reason") ?? "")
    .trim()
    .slice(0, MAX_PERMIT_REASON);
  if (!reason) return error("Escribe el motivo: le llega a la vivienda.");
  const now = new Date();
  const permit = await findPermit(formData, now);
  if (!permit) return error(permitMessages.ended);
  const result = await closeWorkPermit(permit.id, reason, actor, now);
  if (!result.ok) return error(result.message);
  changed();
  const spot = spotLabel(permit.spotId);
  await emailHolders(permit.unitId, { kind: "cancelled", reason }, spot);
  return { status: "success", message: `Permiso anulado: ${spot} quedó libre` };
}

export async function extendWorkPermitAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const actor = await permitSession();
  if (!actor.isAdministration) return error("Solo la administración extiende un permiso por obra.");
  const now = new Date();
  const permit = await findPermit(formData, now);
  if (!permit) return error(permitMessages.ended);
  const until = String(formData.get("until") ?? "");
  if (!permitExtensionDays(permit).includes(until)) return error("Se extiende hasta 2 semanas más.");
  const result = await extendWorkPermit(permit.id, until, actor, now);
  if (!result.ok) return error(result.message);
  changed();
  await emailHolders(permit.unitId, { kind: "extended", to: fullDay(until) }, spotLabel(permit.spotId));
  const label = dayLabel(until, localDate(now, site.timeZone), site.locale).toLowerCase();
  return { status: "success", message: `Permiso extendido hasta ${label}` };
}

async function findPermit(formData: FormData, now: Date, unitId?: string): Promise<WorkPermit | undefined> {
  const id = String(formData.get("id") ?? "");
  const permit = (await getWorkPermits({ unitId })).find((item) => item.id === id);
  return permit && permitActive(permit, localDate(now, site.timeZone)) ? permit : undefined;
}

/** * Correos, solo con "Avisos por correo" encendido; las notificaciones en la app las crea la base. */

async function emailAdministration(input: WorkPermitInput, unitLabel: string) {
  if (!(await getEnabledFeatures()).emailNotices) return;
  const to = await getAdministrationEmails();
  const content = workPermitRequestedEmail({
    communityName: site.name,
    unitLabel,
    spotLabel: spotLabel(input.spotId),
    from: fullDay(input.startsOn),
    to: fullDay(input.endsOn),
    schedule: permitScheduleLabels[input.schedule].label,
    plate: formatPlate(input.plate),
    description: input.description,
    url: new URL(PARKING_OCCUPANCY_HREF, site.url).toString(),
  });
  after(() => Promise.all(to.map((address) => sendEmail(address, content))));
}

async function emailHolders(unitId: string, change: WorkPermitChange, spot: string) {
  if (!(await getEnabledFeatures()).emailNotices) return;
  const to = (await getLivingPeople()).flatMap((person) =>
    person.active && person.email && person.memberships.some((m) => m.unitId === unitId && isUnitHolder(m.relation))
      ? [person.email]
      : [],
  );
  const content = workPermitChangedEmail(
    { communityName: site.name, spotLabel: spot, url: new URL(moduleHrefs.parking, site.url).toString() },
    change,
  );
  after(() => Promise.all(to.map((address) => sendEmail(address, content))));
}
