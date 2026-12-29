"use server";

import { cookies } from "next/headers";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { site } from "@/lib/site";
import {
  cancelParkingReservation,
  createVisitorOccupancy,
  deletePushDevice,
  endConciergeShift,
  getBoothTerm,
  getDowntime,
  extendVisitorStay,
  findLastVisitor,
  getBusySlots,
  getContractedToggles,
  getEnabledFeatures,
  getFrequentVisitors,
  getParkingReservations,
  getParkingRules,
  getResidents,
  getUnit,
  getUnits,
  getVisitorEntries,
  getVisitorPasses,
  registerVisitorEntry,
  registerVisitorExit,
  reserveParkingSpot,
  setToggleEnabled,
  staffCancelParkingReservation,
} from "@/lib/data";
import { sendEmail } from "@/lib/email";
import { moduleHrefs } from "@/lib/navigation";
import { reservationCancelledByStaffEmail } from "@/lib/notifications";
import {
  extendedStay,
  findReservationForVisitor,
  MAX_VISITOR_NOTE,
  parseVisitorEntry,
  visitorKindCountsTowardLimit,
  visitorName,
  visitorOccupancy,
} from "@/lib/visitors";
import { currentForUnit } from "@/lib/parking";
import { findFrequentVisitor } from "@/lib/frequent-visitors";
import { findVisitorPass, passStatus } from "@/lib/visitor-passes";
import { formatPlate, normalizePlate } from "@/lib/plate";
import { formatRut, normalizeForeignId, normalizeRut } from "@/lib/rut";
import { isContractedToggle, togglePermission } from "@/lib/features";
import { formatMoment, formatRange, localDate, localTime, zonedToUtc } from "@/lib/datetime";
import { signOut } from "@/lib/auth";
import { PUSH_DEVICE_COOKIE } from "@/lib/push";
import { CONCIERGE_LAST_COOKIE, CONCIERGE_SHIFT_COOKIE } from "@/lib/concierges";
import { can, isRole } from "@/lib/roles";
import { canDismissNotice, DISMISSED_DOWNTIME_COOKIE, dismissedValue } from "@/lib/downtime";
import { boothText, roleLabel } from "@/lib/booth-terms";
import type { ReservationFormState } from "@/components/parking/ReservationForm";
import type { StaffReservationState } from "@/components/parking/AllReservationsList";
import type { KnownVisitor, VisitorFormState } from "@/components/visitors/VisitorEntryForm";
import type { VisitorExitState } from "@/components/visitors/VisitorEntryList";
import {
  ACTIVE_UNIT_COOKIE,
  DEMO_ROLE_COOKIE,
  DEMO_UNIT_COOKIE,
  demoMode,
  getSession,
  LOGIN_PATH,
  getVisibleModules,
} from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import type { VisitorEntry } from "@/types/content";
import { toggleLabel } from "./administracion/toggles";

const MINUTE = 60_000;
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

/** Reserva un estacionamiento para la vivienda del residente. Las reglas se validan en el servidor. */
export async function reserveParkingAction(
  _prev: ReservationFormState,
  formData: FormData,
): Promise<ReservationFormState> {
  const { resident, unit } = await getSession();
  if (!unit) return { status: "error", message: "Las reservas son por vivienda y tu perfil no tiene una asignada." };
  if (!(await getVisibleModules()).parking) {
    return { status: "error", message: "Las reservas de estacionamientos están desactivadas por la administración." };
  }
  const now = new Date();

  const date = String(formData.get("date") ?? "");
  const start = String(formData.get("start") ?? "");
  const duration = Number(formData.get("duration"));
  const spotId = String(formData.get("spotId") ?? "");
  const startsAt = zonedToUtc(date, start, site.timeZone);
  if (!startsAt || !Number.isInteger(duration) || duration <= 0 || !spotId) {
    return { status: "error", message: "Revisa el día, la hora, la duración y el estacionamiento." };
  }
  const endsAt = new Date(startsAt.getTime() + duration * MINUTE);

  const result = await reserveParkingSpot(
    {
      spotId,
      unitId: unit.id,
      residentId: resident.id,
      startsAt,
      endsAt,
      acceptsAccessibleTerms: formData.get("acceptsAccessibleTerms") === "on",
    },
    now,
  );
  if (!result.ok) return { status: "error", message: result.error.message };

  refresh();
  const spot = site.parking.spots.find((s) => s.id === spotId);
  return {
    status: "success",
    reservationId: result.reservation.id,
    message: `Reservado: ${spot?.label ?? spotId}, ${formatRange(startsAt, endsAt, now, site.locale, site.timeZone)}.`,
  };
}

/** Cancela (o libera, si está en curso) una reserva de la propia vivienda. */
export async function cancelReservationAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { unit } = await getSession();
  if (!unit) return { status: "error", message: "Tu perfil no tiene vivienda para reservar." };
  const now = new Date();
  const id = String(formData.get("id") ?? "");
  const reservation = (await getParkingReservations({ from: now, unitId: unit.id })).find((r) => r.id === id);
  if (!reservation || !(await cancelParkingReservation(id, unit.id, now))) {
    return { status: "error", message: "La reserva ya no existe o ya terminó." };
  }
  refresh();
  const spot = site.parking.spots.find((s) => s.id === reservation.spotId)?.label ?? reservation.spotId;
  const startsAt = new Date(reservation.startsAt);
  return startsAt <= now
    ? { status: "success", message: `${spot} liberado desde ahora.` }
    : {
        status: "success",
        message: `Reserva cancelada: ${spot}, ${formatRange(startsAt, new Date(reservation.endsAt), now, site.locale, site.timeZone)}.`,
      };
}

/**
 * Conserjería o administración cancela (futura) o libera (en curso) la reserva de cualquier vivienda.
 * Al cancelar una futura se avisa a quien la hizo: la notificación en la app la crea la base y siempre llega;
 * el correo, con el motivo, solo con "Avisos por correo". Liberar una en curso no avisa (la visita pudo irse
 * antes de lo previsto).
 */
export async function staffReservationAction(
  _prev: StaffReservationState,
  formData: FormData,
): Promise<StaffReservationState> {
  const { resident } = await getSession();
  if (!can(resident, "parking:cancel-any"))
    return { status: "error", message: "Tu perfil no puede cancelar reservas de otras viviendas." };
  if (!(await getVisibleModules()).parking) {
    return { status: "error", message: "Las reservas de estacionamientos están desactivadas por la administración." };
  }
  const now = new Date();
  const before = await staffCancelParkingReservation(String(formData.get("id") ?? ""), now);
  if (!before)
    return { status: "error", message: "La reserva ya no está vigente: puede que alguien la haya cancelado antes." };
  refresh();

  const spotLabel = site.parking.spots.find((spot) => spot.id === before.spotId)?.label ?? before.spotId;
  const startsAt = new Date(before.startsAt);
  if (startsAt <= now) return { status: "success", message: `${spotLabel} liberado.` };

  const rangeLabel = formatRange(startsAt, new Date(before.endsAt), now, site.locale, site.timeZone);
  const owner = (await getResidents()).find((r) => r.id === before.residentId);
  const ownerName = owner?.name ?? "quien reservó";
  const emails = (await getEnabledFeatures()).emailNotices;
  const sent =
    owner?.email && emails
      ? await sendEmail(
          owner.email,
          reservationCancelledByStaffEmail({
            communityName: site.name,
            residentName: owner.name,
            spotLabel,
            rangeLabel,
            cancelledBy: roleLabel(resident.role, await getBoothTerm()),
            term: await getBoothTerm(),
            reason: String(formData.get("reason") ?? "").slice(0, 300),
            url: new URL(moduleHrefs.parking, site.url).toString(),
          }),
        )
      : "skipped";
  const cancelled = `Cancelada la reserva del ${spotLabel} (${rangeLabel}).`;
  if (sent === "sent")
    return { status: "success", message: `${cancelled} Avisamos a ${ownerName} en la app y por correo.` };
  return { status: "success", message: `${cancelled} Avisamos a ${ownerName} en la app.` };
}

/**
 * Conserjería registra el ingreso de una visita. Si estaciona en uno de visitas: usa la reserva de la
 * vivienda si tiene una para ahora; si no, registra la ocupación por el máximo de horas de una reserva
 * (no se le pregunta a la visita cuánto se queda). En ambos casos se libera al registrar su salida.
 */
export async function registerVisitorAction(_prev: VisitorFormState, formData: FormData): Promise<VisitorFormState> {
  const { resident } = await getSession();
  if (!can(resident, "visitors:manage")) return { status: "error", message: "Tu perfil no puede registrar visitas." };
  if (!(await getVisibleModules()).visitors) {
    return { status: "error", message: "El registro de visitas está desactivado por la administración." };
  }
  const field = (name: string) => String(formData.get(name) ?? "");
  const units = await getUnits();
  const parsed = parseVisitorEntry(
    {
      unitId: field("unitId"),
      kind: field("kind"),
      unidentified: field("unidentified"),
      description: field("description"),
      firstName: field("firstName"),
      lastName: field("lastName"),
      rut: field("rut"),
      foreignDocument: field("foreignDocument"),
      phone: field("phone"),
      plate: field("plate"),
      foreignPlate: field("foreignPlate"),
      parking: field("parking"),
      spotId: field("spotId"),
      company: field("company"),
    },
    { unitIds: units.map((unit) => unit.id), spots: site.parking.spots, phone: site.visitors.phone },
  );
  if (!parsed.ok) return { status: "error", message: "Revisa los campos marcados.", fieldErrors: parsed.fieldErrors };

  const { input } = parsed;
  // * Visita frecuente aprobada de esa vivienda (por su documento o patente): el ingreso queda marcado.
  const features = await getEnabledFeatures();
  const frequent =
    !input.unidentified && features.visitorsFrequent
      ? findFrequentVisitor(await getFrequentVisitors({ unitId: input.unitId, statuses: ["approved"] }), {
          unitId: input.unitId,
          rut: input.rut,
          foreignId: input.foreignId,
          plate: input.plate,
        })
      : undefined;
  const now = new Date();
  /**
   * * Autorización previa de esa persona para hoy y esa vivienda: se usa sola, con o sin su QR. Se busca por el
   * * documento: si llega otra persona con el QR, entra como cualquier visita y la autorización no se gasta. La de
   * * una empresa vale también por sus patentes.
   */
  const today = localDate(now, site.timeZone);
  const pass =
    !input.unidentified && features.visitorsPass
      ? findVisitorPass(
          (await getVisitorPasses({ unitId: input.unitId, from: today, to: today })).filter(
            (candidate) => passStatus(candidate, today) === "today",
          ),
          input,
        )
      : undefined;
  const unitLabel = units.find((unit) => unit.id === input.unitId)?.label ?? input.unitId;
  const time = (date: Date) => localTime(date, site.timeZone);
  let reservationId: string | undefined;
  let note = "";
  if (input.spotId) {
    const spotLabel = site.parking.spots.find((spot) => spot.id === input.spotId)?.label ?? input.spotId;
    const [unitReservations, { maxHours, maxActivePerUnit }] = await Promise.all([
      getParkingReservations({ from: now, unitId: input.unitId }),
      getParkingRules(),
    ]);
    const reservation = findReservationForVisitor(unitReservations, input.unitId, input.spotId, now);
    if (reservation) {
      reservationId = reservation.id;
      note = ` Ocupa el ${spotLabel} con la reserva de la vivienda hasta las ${time(new Date(reservation.endsAt))}.`;
    } else {
      const occupancy = visitorOccupancy(await getBusySlots(now), input.spotId, now, maxHours);
      const taken = {
        status: "error" as const,
        message: "Revisa los campos marcados.",
        fieldErrors: { spotId: `El ${spotLabel} está ocupado ahora. Elige otro.` },
      };
      if (!occupancy) return taken;
      // * Un servicio no cuenta para el límite de la vivienda; una visita sí, pero entra igual aunque lo pase.
      const countsTowardLimit = visitorKindCountsTowardLimit[input.kind];
      const created = await createVisitorOccupancy({
        unitId: input.unitId,
        spotId: input.spotId,
        personId: resident.id,
        startsAt: occupancy.startsAt,
        endsAt: occupancy.endsAt,
        countsTowardLimit,
      });
      if (!created.ok) return taken;
      reservationId = created.reservationId;
      note =
        ` Ocupa el ${spotLabel} hasta las ${time(occupancy.endsAt)}` +
        (occupancy.shortened ? ": desde esa hora lo tiene reservado otra vivienda." : ` (${maxHours} h).`);
      const load = currentForUnit(unitReservations, input.unitId, now).length;
      if (countsTowardLimit && load >= maxActivePerUnit) {
        note += ` Ojo: ${unitLabel} ya tenía ${load} reservas vigentes (máximo ${maxActivePerUnit}); con esta visita son ${load + 1}.`;
      }
    }
  }

  let entryId: string;
  try {
    entryId = (
      await registerVisitorEntry(
        { ...input, reservationId, frequentVisitorId: frequent?.id, visitorPassId: pass?.id },
        now,
      )
    ).id;
  } catch {
    return { status: "error", message: "No se pudo registrar el ingreso. Inténtalo de nuevo." };
  }
  refresh();
  return {
    status: "success",
    message: `Ingreso registrado: ${visitorName(input)} a ${unitLabel}${frequent ? " (visita frecuente)" : pass ? " (autorizada)" : ""}.${note}`,
    entryId,
  };
}

/** Un ingreso anterior → los datos que completan el formulario. */
function knownVisitor(last: VisitorEntry): KnownVisitor {
  return {
    kind: last.kind,
    unitId: last.unitId,
    firstName: last.firstName ?? "",
    lastName: last.lastName ?? "",
    // * Un extranjero vuelve con su documento en el mismo campo y la casilla marcada.
    rut: last.rut ? formatRut(last.rut) : (last.foreignId ?? ""),
    foreignDocument: Boolean(last.foreignId),
    phone: last.phone ?? "",
    plate: last.plate ? formatPlate(last.plate) : "",
    company: last.company,
    lastVisit: formatMoment(new Date(last.enteredAt), new Date(), site.locale, site.timeZone),
  };
}

/** Ingresos que se revisan para encontrar a una visita por su nombre. */
const UNIT_VISITORS_LIMIT = 200;

/**
 * Quiénes ya vinieron a esa vivienda, cada persona una vez (su último ingreso): la caseta se acuerda de la casa y el
 * nombre, no del RUT.
 */
export async function findUnitVisitorsAction(unitId: string): Promise<KnownVisitor[]> {
  const { resident } = await getSession();
  if (!can(resident, "visitors:manage") || !(await getVisibleModules()).visitors) return [];
  const entries = await getVisitorEntries({ unitId, limit: UNIT_VISITORS_LIMIT });
  const people = new Map<string, VisitorEntry>();
  for (const entry of entries) {
    const document = entry.rut ?? entry.foreignId;
    if (document && !people.has(document)) people.set(document, entry);
  }
  return [...people.values()].map(knownVisitor);
}

/** Datos del último ingreso con esa patente, ese RUT o ese documento, para no volver a escribirlos (visitas frecuentes). */
export async function findVisitorAction(query: {
  plate?: string;
  rut?: string;
  foreignId?: string;
}): Promise<KnownVisitor | null> {
  const { resident } = await getSession();
  if (!can(resident, "visitors:manage")) return null;
  const plate = query.plate
    ? (normalizePlate(query.plate) ?? normalizePlate(query.plate, { foreign: true }) ?? undefined)
    : undefined;
  const rut = query.rut ? (normalizeRut(query.rut) ?? undefined) : undefined;
  const foreignId = query.foreignId ? (normalizeForeignId(query.foreignId) ?? undefined) : undefined;
  if (!plate && !rut && !foreignId) return null;
  const last = await findLastVisitor({ plate, rut, foreignId });
  return last && knownVisitor(last);
}

/** Registra la salida de una visita y libera la reserva en curso que ocupaba. */
export async function registerVisitorExitAction(
  _prev: VisitorExitState,
  formData: FormData,
): Promise<VisitorExitState> {
  const { resident } = await getSession();
  if (!can(resident, "visitors:manage")) return { status: "error", message: "Tu perfil no puede registrar salidas." };
  const result = await registerVisitorExit(String(formData.get("id") ?? ""), new Date());
  if (!result) return { status: "error", message: "Esa visita ya tenía su salida registrada." };
  refresh();
  return {
    status: "success",
    message: result.released ? "Salida registrada. El estacionamiento que ocupaba quedó libre." : "Salida registrada.",
  };
}

/**
 * Conserjería o administración extienden el plazo de una visita que sigue dentro, sin pasar la
 * siguiente reserva de ese estacionamiento. La nota (ej: quién lo autorizó) queda en la visita.
 */
export async function extendVisitorStayAction(_prev: VisitorExitState, formData: FormData): Promise<VisitorExitState> {
  const { resident } = await getSession();
  if (!can(resident, "visitors:manage")) return { status: "error", message: "Tu perfil no puede extender plazos." };
  if (!(await getVisibleModules()).visitors) {
    return { status: "error", message: "El registro de visitas está desactivado por la administración." };
  }
  const hours = Number(formData.get("hours"));
  if (!site.visitors.extendHourOptions.includes(hours))
    return { status: "error", message: "Elige cuántas horas extender." };
  const note = String(formData.get("note") ?? "").trim();
  if (note.length > MAX_VISITOR_NOTE)
    return { status: "error", message: `La nota puede tener como máximo ${MAX_VISITOR_NOTE} caracteres.` };

  const now = new Date();
  const id = String(formData.get("id") ?? "");
  const gone = { status: "error" as const, message: "Esa visita ya salió o no ocupa un estacionamiento de visitas." };
  const entry = (await getVisitorEntries({ open: true })).find((e) => e.id === id);
  if (!entry?.reservationId) return gone;
  const reservations = await getParkingReservations({ from: new Date(entry.enteredAt) });
  const reservation = reservations.find((r) => r.id === entry.reservationId);
  if (!reservation) return gone;

  const spotLabel = site.parking.spots.find((spot) => spot.id === reservation.spotId)?.label ?? reservation.spotId;
  const taken = {
    status: "error" as const,
    message: `El ${spotLabel} ya lo tiene reservado otra vivienda: la visita debe cambiarse de estacionamiento o retirarse.`,
  };
  const stay = extendedStay(reservation, reservations, hours, now);
  if (!stay) return taken;
  const result = await extendVisitorStay(id, stay.endsAt, note || undefined, now);
  if (result === "taken") return taken;
  if (result === "not-found") return gone;
  refresh();
  const until = localTime(stay.endsAt, site.timeZone);
  return {
    status: "success",
    message: stay.shortened
      ? `Plazo extendido solo hasta las ${until}: a esa hora el ${spotLabel} lo tiene reservado otra vivienda.`
      : `Plazo extendido hasta las ${until}.`,
  };
}

/** Enciende o apaga un módulo o una sección. Solo comité, administración y super administrador. */
export async function setModuleEnabledAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, "modules:manage")) return { status: "error", message: "Tu perfil no puede cambiar los módulos." };
  const key = String(formData.get("key") ?? "");
  if (!isContractedToggle(await getContractedToggles(), key))
    return { status: "error", message: "Ese módulo no está contratado." };
  if (!can(resident, togglePermission(key)))
    return {
      status: "error",
      message: boothText(`${toggleLabel(key)} lo enciende o apaga la administración.`, await getBoothTerm()),
    };
  const enabled = formData.get("enabled") === "true";
  await setToggleEnabled(key, enabled);
  // * refresh() no basta: el cambio afecta al layout (la navegación), no solo a la página actual.
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: boothText(`${toggleLabel(key)}: ${enabled ? "encendido" : "apagado"}.`, await getBoothTerm()),
  };
}

/** Modo demo: cambia la vivienda y el perfil con que se navega, para probar límites y permisos. */
export async function setDemoProfileAction(formData: FormData): Promise<void> {
  if (!demoMode) return;
  const cookieStore = await cookies();
  const unitId = String(formData.get("unitId") ?? "");
  if (await getUnit(unitId)) cookieStore.set(DEMO_UNIT_COOKIE, unitId, cookieOptions);
  const role = String(formData.get("role") ?? "");
  if (isRole(role)) cookieStore.set(DEMO_ROLE_COOKIE, role, cookieOptions);
  refresh();
}

/** Oculta el aviso de la mantención programada hasta mañana (el día de la mantención no se puede). */
export async function dismissDowntimeNoticeAction(): Promise<void> {
  const downtime = await getDowntime();
  const now = new Date();
  if (!downtime || !canDismissNotice(downtime, now, site.timeZone)) return;
  (await cookies()).set(DISMISSED_DOWNTIME_COOKIE, dismissedValue(downtime.id, now, site.timeZone), {
    ...cookieOptions,
    maxAge: 60 * 60 * 24 * 2,
  });
  refresh();
}

/** Elige con cuál de sus viviendas usa la app quien pertenece a varias. Solo acepta una suya. */
export async function setActiveUnitAction(formData: FormData): Promise<void> {
  const { units } = await getSession();
  const unitId = String(formData.get("unitId") ?? "");
  if (!units.some((unit) => unit.id === unitId)) return;
  (await cookies()).set(ACTIVE_UNIT_COOKIE, unitId, cookieOptions);
  // * Cambia también la navegación (con o sin vivienda), no solo la página actual.
  revalidatePath("/", "layout");
}

export async function signOutAction(): Promise<void> {
  if (demoMode) return;
  const { resident } = await getSession();
  const jar = await cookies();
  // * La caseta que cierra sesión entrega también el turno: si no, quedaría abierto a nombre de quien se fue.
  if (resident.role === "concierge" && jar.has(CONCIERGE_SHIFT_COOKIE)) {
    await endConciergeShift();
    jar.delete(CONCIERGE_SHIFT_COOKIE);
    jar.delete(CONCIERGE_LAST_COOKIE);
  }
  // * Este dispositivo deja de recibir sus avisos: lo puede usar otra persona. Si falla, igual se cierra la sesión.
  const pushDevice = jar.get(PUSH_DEVICE_COOKIE)?.value;
  if (pushDevice) {
    await deletePushDevice(pushDevice).catch((error: unknown) => console.error(error));
    jar.delete(PUSH_DEVICE_COOKIE);
  }
  await signOut();
  jar.delete(ACTIVE_UNIT_COOKIE);
  redirect(LOGIN_PATH);
}
