"use server";

import { after } from "next/server";
import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import {
  addFrequentVisitorPlate,
  getAdministrationEmails,
  getEnabledFeatures,
  getEnabledModules,
  getFrequentVisitors,
  getPeople,
  getUnits,
  removeFrequentVisitor,
  removeFrequentVisitorPlate,
  requestFrequentVisitor,
  reviewFrequentVisitor,
  setFrequentVisitorLimit,
  type FrequentVisitorActor,
  getBoothTerm,
} from "@/lib/data";
import { sendEmail } from "@/lib/email";
import {
  canManageFrequentVisitors,
  frequentVisitorName,
  MAX_REVIEW_NOTE,
  parseFrequentPlate,
  parseFrequentVisitor,
  type FrequentVisitorFormFields,
} from "@/lib/frequent-visitors";
import { FREQUENT_REVIEW_HREF, FREQUENT_VISITORS_HREF, moduleHrefs } from "@/lib/navigation";
import { frequentVisitorEmail, type FrequentVisitorNotice } from "@/lib/notifications";
import { formatPlate } from "@/lib/plate";
import { can } from "@/lib/roles";
import { getSession, type Session } from "@/lib/session";
import type { FrequentVisitor } from "@/types/content";
import type { ActionResult } from "@/components/ui/action-result";
import type { FrequentVisitorFormState } from "@/components/visitors/FrequentVisitorForm";

/**
 * * Visitas frecuentes. Cada acción vuelve a validar la sesión, la sección encendida y quién puede: la
 * * administración (todo, y lo suyo queda aprobado) o el propietario, cónyuge o arrendatario de la
 * * vivienda activa (lo suyo queda pendiente). Con Supabase, la base lo vuelve a exigir.
 */

const off: ActionResult = { status: "error", message: "Las visitas frecuentes están desactivadas." };
const forbidden: ActionResult = {
  status: "error",
  message: "Solo el propietario, su cónyuge o el arrendatario cambian las visitas frecuentes.",
};
const gone: ActionResult = { status: "error", message: "Esa visita frecuente ya no existe. Recarga la página." };

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** La sesión, si la sección está encendida (con su módulo). */
async function frequentSession(): Promise<Session | null> {
  const [session, modules, features] = await Promise.all([getSession(), getEnabledModules(), getEnabledFeatures()]);
  return modules.visitors && features.visitorsFrequent ? session : null;
}

/** Quién toca las visitas frecuentes de esa vivienda, o null si no puede. */
function actorFor(session: Session, unitId: string): FrequentVisitorActor | null {
  const personId = session.resident.id;
  if (can(session.resident.role, "frequent-visitors:review")) return { personId, admin: true };
  if (session.unit?.id === unitId && canManageFrequentVisitors(session.resident.relation))
    return { personId, admin: false };
  return null;
}

async function findVisitor(id: string): Promise<FrequentVisitor | undefined> {
  return (await getFrequentVisitors({ statuses: ["pending", "approved"] })).find((visitor) => visitor.id === id);
}

async function unitLabel(unitId: string): Promise<string> {
  return (await getUnits()).find((unit) => unit.id === unitId)?.label ?? unitId;
}

/**
 * Correo en segundo plano (no demora la respuesta), si "Avisos por correo" está encendido: la notificación en la
 * app la crea la base y siempre llega. Sin destinatarios o en el modo demo, no sale.
 */
async function email(to: string[], notice: FrequentVisitorNotice, href: string) {
  if (!to.length || !(await getEnabledFeatures()).emailNotices) return;
  const content = frequentVisitorEmail({
    ...notice,
    term: await getBoothTerm(),
    communityName: site.name,
    url: new URL(href, site.url).toString(),
  });
  after(async () => {
    await Promise.all(to.map((address) => sendEmail(address, content)));
  });
}

/** Aviso a la administración de lo que hizo la vivienda (no de lo que hizo ella misma). */
async function notifyAdministration(actor: FrequentVisitorActor, notice: FrequentVisitorNotice) {
  if (actor.admin) return;
  await email(await getAdministrationEmails(), notice, FREQUENT_REVIEW_HREF);
}

/** El libro cambió: lo muestran Visitas frecuentes, la bandeja, el registro de ingreso y el aviso del inicio. */
function changed() {
  for (const href of [FREQUENT_VISITORS_HREF, FREQUENT_REVIEW_HREF, moduleHrefs.visitors, "/"]) revalidatePath(href);
  refresh();
}

/** La vivienda pide una visita frecuente (queda pendiente) o la administración la carga (queda aprobada). */
export async function requestFrequentVisitorAction(
  _prev: FrequentVisitorFormState,
  formData: FormData,
): Promise<FrequentVisitorFormState> {
  const session = await frequentSession();
  if (!session) return off;
  const fields = Object.fromEntries(
    (["unitId", "firstName", "lastName", "rut", "foreignDocument", "relation", "plate", "foreignPlate"] as const).map(
      (name) => [name, field(formData, name)],
    ),
  ) as FrequentVisitorFormFields;
  // * La administración elige la vivienda; un vecino solo pide para la suya.
  const actor = actorFor(session, fields.unitId);
  if (!actor) return forbidden;
  const units = await getUnits();
  const parsed = parseFrequentVisitor(fields, { unitIds: units.map((unit) => unit.id) });
  if (!parsed.ok) return { status: "error", message: "Revisa los campos marcados.", fieldErrors: parsed.fieldErrors };

  const result = await requestFrequentVisitor(parsed.input, actor);
  if (!result.ok) return { status: "error", message: result.message };
  const name = frequentVisitorName(parsed.input);
  const label = units.find((unit) => unit.id === parsed.input.unitId)?.label ?? parsed.input.unitId;
  await notifyAdministration(actor, { kind: "requested", unitLabel: label, visitorName: name });
  changed();
  return {
    status: "success",
    message: actor.admin ? `${name} agregada a ${label}` : `${name} quedó pendiente de aprobación`,
  };
}

/** Patente nueva de una visita frecuente: pendiente salvo que la agregue la administración. */
export async function addFrequentPlateAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await frequentSession();
  if (!session) return off;
  const visitor = await findVisitor(field(formData, "id"));
  if (!visitor) return gone;
  const actor = actorFor(session, visitor.unitId);
  if (!actor) return forbidden;
  const parsed = parseFrequentPlate(
    field(formData, "plate"),
    field(formData, "foreign") === "on",
    visitor.plates.length,
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const result = await addFrequentVisitorPlate(visitor.id, parsed.plate, actor);
  if (!result.ok) return { status: "error", message: result.message };
  const plate = formatPlate(parsed.plate);
  const name = frequentVisitorName(visitor);
  await notifyAdministration(actor, {
    kind: "plate-requested",
    unitLabel: await unitLabel(visitor.unitId),
    visitorName: name,
    plate,
  });
  changed();
  return {
    status: "success",
    message: actor.admin ? `Patente ${plate} agregada a ${name}` : `Patente ${plate} pendiente de aprobación`,
  };
}

/** Quitar una patente es inmediato; se avisa a la administración. */
export async function removeFrequentPlateAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await frequentSession();
  if (!session) return off;
  const plateId = field(formData, "plateId");
  const visitor = (await getFrequentVisitors({ statuses: ["pending", "approved"] })).find((v) =>
    v.plates.some((plate) => plate.id === plateId),
  );
  if (!visitor) return gone;
  const actor = actorFor(session, visitor.unitId);
  if (!actor) return forbidden;
  const result = await removeFrequentVisitorPlate(plateId);
  if (!result.ok) return { status: "error", message: result.message };
  const plate = formatPlate(visitor.plates.find((p) => p.id === plateId)?.plate ?? "");
  await notifyAdministration(actor, {
    kind: "plate-removed",
    unitLabel: await unitLabel(visitor.unitId),
    visitorName: frequentVisitorName(visitor),
    plate,
  });
  changed();
  return { status: "success", message: `Patente ${plate} quitada` };
}

/** Dar de baja es inmediato: desde ya, conserjería debe anunciarla. Se avisa a la administración. */
export async function removeFrequentVisitorAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await frequentSession();
  if (!session) return off;
  const visitor = await findVisitor(field(formData, "id"));
  if (!visitor) return gone;
  const actor = actorFor(session, visitor.unitId);
  if (!actor) return forbidden;
  const result = await removeFrequentVisitor(visitor.id, actor);
  if (!result.ok) return { status: "error", message: result.message };
  const name = frequentVisitorName(visitor);
  await notifyAdministration(actor, { kind: "removed", unitLabel: await unitLabel(visitor.unitId), visitorName: name });
  changed();
  return { status: "success", message: `${name} dada de baja` };
}

/** Visto bueno de la administración, con una nota opcional que ve quien la pidió (y le llega por correo). */
export async function reviewFrequentVisitorAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await frequentSession();
  if (!session) return off;
  if (!can(session.resident.role, "frequent-visitors:review"))
    return { status: "error", message: "Solo la administración aprueba las visitas frecuentes." };
  const decision = field(formData, "decision");
  if (decision !== "approve" && decision !== "reject") return { status: "error", message: "Elige aprobar o rechazar." };
  const note = field(formData, "note").trim();
  if (note.length > MAX_REVIEW_NOTE)
    return { status: "error", message: `La nota puede tener como máximo ${MAX_REVIEW_NOTE} caracteres.` };
  const visitor = await findVisitor(field(formData, "id"));
  if (!visitor) return gone;
  const approve = decision === "approve";
  const result = await reviewFrequentVisitor(visitor.id, approve, note || undefined, {
    personId: session.resident.id,
    admin: true,
  });
  if (!result.ok) return { status: "error", message: result.message };

  const name = frequentVisitorName(visitor);
  const requester = visitor.requestedBy
    ? (await getPeople()).find((person) => person.id === visitor.requestedBy && person.active)
    : undefined;
  if (requester?.email)
    await email(
      [requester.email],
      { kind: "reviewed", residentName: requester.name, visitorName: name, approved: approve, note: note || undefined },
      FREQUENT_VISITORS_HREF,
    );
  changed();
  return { status: "success", message: approve ? `${name} aprobada` : `${name} rechazada` };
}

/** Cupos de visitas frecuentes por vivienda (la administración). */
export async function setFrequentLimitAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await frequentSession();
  if (!session) return off;
  if (!can(session.resident.role, "frequent-visitors:review"))
    return { status: "error", message: "Solo la administración cambia el límite." };
  const limit = Number(field(formData, "limit"));
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    return { status: "error", message: "Escribe un número entre 1 y 50." };
  const result = await setFrequentVisitorLimit(limit);
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: `Límite: ${limit} visitas frecuentes por vivienda` };
}
