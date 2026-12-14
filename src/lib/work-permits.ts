import { addDays, dayLabel, localDate, zonedToUtc } from "@/lib/datetime";
import { plateSchema, REQUIRED_MESSAGE, requiredText } from "@/lib/form-schemas";
import { overlaps } from "@/lib/parking";
import type { BusySlot, WorkPermit, WorkPermitInput, WorkPermitSchedule } from "@/types/content";
import type { ParkingSpot } from "@/types/site";

/**
 * Reglas del permiso por obra: los estacionamientos son de las visitas, pero una casa en construcción puede no tener
 * dónde dejar su auto. Un titular lo registra y rige de inmediato; la administración lo sabe, lo puede anular y es
 * la única que lo extiende o da otro antes de que pase la pausa.
 * * La base vuelve a exigir quién, los plazos y los máximos (create_work_permit(), extend_work_permit()).
 */

/** Días que dura como máximo, y que se extiende cada vez. Debe coincidir con la base. */
export const MAX_PERMIT_DAYS = 14;

/** Con cuánta anticipación se registra. Debe coincidir con la base. */
export const PERMIT_ADVANCE_DAYS = 14;

/** Días tras el último permiso en que solo la administración da otro. Debe coincidir con la base. */
export const PERMIT_PAUSE_DAYS = 30;

/** Permisos a la vez en el condominio. La administración puede pasarlo. Debe coincidir con la base. */
export const MAX_PERMITS = 2;

export const MAX_PERMIT_DESCRIPTION = 200;
export const MAX_PERMIT_REASON = 300;

/** Horario de día. Debe coincidir con add_work_permit_slots(). */
const DAYTIME = { from: "08:00", to: "20:00" } as const;

export const permitScheduleLabels: Record<WorkPermitSchedule, { label: string; hint: string }> = {
  daytime: { label: "De 8:00 a 20:00", hint: "De noche queda para las visitas" },
  "all-day": { label: "Día y noche", hint: "Si tampoco puedes guardarlo de noche" },
};

export const isPermitSchedule = (value: string): value is WorkPermitSchedule =>
  Object.hasOwn(permitScheduleLabels, value);

type Days = Pick<WorkPermit, "startsOn" | "endsOn">;
type Closable = Days & Pick<WorkPermit, "closedAt">;

/** Vigente o por empezar. `today`: "AAAA-MM-DD" en la zona del condominio. */
export const permitActive = (permit: Closable, today: string) => !permit.closedAt && permit.endsOn >= today;

/** Último día en que rigió, o null si se cerró antes de empezar (no cuenta para la pausa). */
export function permitLastDay(permit: Closable, timeZone: string): string | null {
  if (!permit.closedAt) return permit.endsOn;
  const closed = localDate(new Date(permit.closedAt), timeZone);
  if (closed < permit.startsOn) return null;
  return closed < permit.endsOn ? closed : permit.endsOn;
}

/** Primer día en que la vivienda puede registrar otro por su cuenta; null si nunca ha tenido uno. */
export function permitPauseEnd(permits: Closable[], timeZone: string): string | null {
  const last = permits
    .flatMap((permit) => permitLastDay(permit, timeZone) ?? [])
    .toSorted()
    .at(-1);
  return last ? addDays(last, PERMIT_PAUSE_DAYS + 1) : null;
}

/** Los horarios que ocupa desde `from`: uno si es día y noche, uno por día si es de día. Sin los que ya pasaron. */
export function permitRanges(
  { startsOn, endsOn, schedule }: Days & { schedule: WorkPermitSchedule },
  now: Date,
  timeZone: string,
): { startsAt: Date; endsAt: Date }[] {
  const days: [string, string, string, string][] = [];
  if (schedule === "all-day") days.push([startsOn, "00:00", addDays(endsOn, 1), "00:00"]);
  else for (let day = startsOn; day <= endsOn; day = addDays(day, 1)) days.push([day, DAYTIME.from, day, DAYTIME.to]);
  return days.flatMap(([from, start, to, end]) => {
    const startsAt = zonedToUtc(from, start, timeZone);
    const endsAt = zonedToUtc(to, end, timeZone);
    if (!startsAt || !endsAt || endsAt <= now) return [];
    return [{ startsAt: startsAt < now ? now : startsAt, endsAt }];
  });
}

/** Estacionamientos libres en todos esos horarios: el permiso usa siempre el mismo. */
export function permitSpots(
  spots: ParkingSpot[],
  busy: BusySlot[],
  ranges: { startsAt: Date; endsAt: Date }[],
): ParkingSpot[] {
  const taken = new Set(
    busy
      .filter((slot) =>
        ranges.some((range) => overlaps(range.startsAt, range.endsAt, new Date(slot.startsAt), new Date(slot.endsAt))),
      )
      .map((slot) => slot.spotId),
  );
  return spots.filter((spot) => !taken.has(spot.id));
}

const daysFrom = (first: string, count: number) => Array.from({ length: count }, (_, days) => addDays(first, days));

/** Días en que puede partir: desde hoy (o desde que termina la pausa). Vacío si la pausa sigue. */
export const permitStartDays = (today: string, notBefore?: string | null) =>
  daysFrom(today, PERMIT_ADVANCE_DAYS + 1).filter((day) => !notBefore || day >= notBefore);

/** Días en que puede terminar, si parte ese día. */
export const permitEndDays = (startsOn: string) => daysFrom(startsOn, MAX_PERMIT_DAYS);

/** Días hasta los que la administración lo puede extender. */
export const permitExtensionDays = (permit: Days) => daysFrom(addDays(permit.endsOn, 1), MAX_PERMIT_DAYS);

/** "Hoy – dom 27 dic"; si es un solo día, "Hoy". */
export function permitDaysLabel({ startsOn, endsOn }: Days, today: string, locale: string): string {
  const [from, to] = [startsOn, endsOn].map((day) => dayLabel(day, today, locale));
  return startsOn === endsOn ? from : `${from} – ${to}`;
}

export const permitMessages = {
  unauthorized: "Primero pide la autorización de la obra a la administración.",
  active: "La vivienda ya tiene un permiso por obra vigente.",
  pause: `Tu último permiso terminó hace menos de ${PERMIT_PAUSE_DAYS} días. Pídele otro a la administración.`,
  full: `Ya hay ${MAX_PERMITS} permisos por obra en esas fechas. Elige otras o habla con la administración.`,
  ended: "Ese permiso ya terminó.",
  taken: "Ese estacionamiento ya está reservado en esas fechas.",
} as const;

/**
 * Los máximos que no dependen del formulario: uno por casa, la pausa y los del condominio. `permits`: todos los del
 * condominio. La administración solo respeta el primero. Como create_work_permit() en la base.
 */
export function permitLimit(
  input: Days & { unitId: string },
  permits: WorkPermit[],
  context: { today: string; timeZone: string; isAdministration: boolean },
): string | null {
  const own = permits.filter((permit) => permit.unitId === input.unitId);
  if (own.some((permit) => permitActive(permit, context.today))) return permitMessages.active;
  if (context.isAdministration) return null;
  const pauseEnd = permitPauseEnd(own, context.timeZone);
  if (pauseEnd && input.startsOn < pauseEnd) return permitMessages.pause;
  const open = permits.filter((permit) => !permit.closedAt);
  const full = permitEndDays(input.startsOn)
    .filter((day) => day <= input.endsOn)
    .some((day) => open.filter((permit) => permit.startsOn <= day && day <= permit.endsOn).length >= MAX_PERMITS);
  return full ? permitMessages.full : null;
}

export type WorkPermitFields = {
  /** Solo lo elige la administración; para la vivienda, la suya. */
  unitId: string;
  description: string;
  startsOn: string;
  endsOn: string;
  schedule: string;
  plate: string;
  /** "on" si la patente es extranjera. */
  foreignPlate: string;
  spotId: string;
  /** "on" si el vecino declara que su obra ya está autorizada. */
  authorized: string;
};

export type WorkPermitField = keyof WorkPermitFields;
export type WorkPermitErrors = Partial<Record<WorkPermitField, string>>;

type Context = {
  /** Días en que puede partir (`permitStartDays`). */
  startDays: string[];
  /** Los que puede elegir quien lo registra. */
  spots: ParkingSpot[];
  busy: BusySlot[];
  now: Date;
  timeZone: string;
  /** La vivienda declara que su obra ya está autorizada; la administración no, porque es quien la autoriza. */
  needsAuthorization: boolean;
};

/** Valida y normaliza el formulario: el mismo en el navegador y en el servidor. */
export function parseWorkPermit(
  fields: WorkPermitFields,
  { startDays, spots, busy, now, timeZone, needsAuthorization }: Context,
): { ok: true; input: WorkPermitInput } | { ok: false; fieldErrors: WorkPermitErrors } {
  const fieldErrors: WorkPermitErrors = {};
  if (needsAuthorization && fields.authorized !== "on") fieldErrors.authorized = permitMessages.unauthorized;
  if (!fields.unitId) fieldErrors.unitId = REQUIRED_MESSAGE;

  const description = requiredText("obra", MAX_PERMIT_DESCRIPTION).safeParse(fields.description);
  if (!description.success) fieldErrors.description = description.error.issues[0]?.message;

  if (!startDays.includes(fields.startsOn)) fieldErrors.startsOn = "Elige un día de la lista.";
  else if (!permitEndDays(fields.startsOn).includes(fields.endsOn))
    fieldErrors.endsOn = "El permiso dura como máximo 2 semanas.";

  const schedule = isPermitSchedule(fields.schedule) ? fields.schedule : null;
  if (!schedule) fieldErrors.schedule = REQUIRED_MESSAGE;

  if (!fields.plate.trim()) fieldErrors.plate = REQUIRED_MESSAGE;
  const plate = plateSchema(fields.foreignPlate === "on").safeParse(fields.plate);
  if (!plate.success) fieldErrors.plate ??= plate.error.issues[0]?.message;

  if (schedule && !fieldErrors.startsOn && !fieldErrors.endsOn) {
    const ranges = permitRanges({ startsOn: fields.startsOn, endsOn: fields.endsOn, schedule }, now, timeZone);
    if (!ranges.length) fieldErrors.startsOn = "Por hoy ya terminó ese horario. Elige otro día.";
    else if (!fields.spotId) fieldErrors.spotId = "Elige un estacionamiento libre.";
    else if (!permitSpots(spots, busy, ranges).some((spot) => spot.id === fields.spotId))
      fieldErrors.spotId = permitMessages.taken;
  }

  if (!description.success || !plate.success || !schedule || Object.keys(fieldErrors).length > 0)
    return { ok: false, fieldErrors };
  return {
    ok: true,
    input: {
      unitId: fields.unitId,
      spotId: fields.spotId,
      plate: plate.data,
      description: description.data,
      startsOn: fields.startsOn,
      endsOn: fields.endsOn,
      schedule,
    },
  };
}
