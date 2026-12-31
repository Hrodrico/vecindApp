import { site } from "@/lib/site";
import { formatDuration, formatMoment, localTime } from "@/lib/datetime";
import { currentForUnit } from "@/lib/parking";
import { formatPlate } from "@/lib/plate";
import { formatDocument } from "@/lib/rut";
import {
  EARLY_ARRIVAL_MINUTES,
  overstaySlots,
  visitorKindLabels,
  visitorName,
  visitorParkingLabels,
  visitorStay,
  type StayStatus,
} from "@/lib/visitors";
import type { ParkingReservation, Unit, VisitorEntry } from "@/types/content";
import type { SpotOption } from "@/components/visitors/VisitorEntryForm";
import type { VisitorEntryItem } from "@/components/visitors/VisitorEntryList";
import { normalizeSearch } from "@/lib/search";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";

const moment = (iso: string, now: Date) => formatMoment(new Date(iso), now, site.locale, site.timeZone);

const MINUTE = 60_000;
const stayOrder: Record<StayStatus, number> = { overdue: 0, soon: 1, ok: 2 };

/** Plazo de cada visita que sigue dentro y ocupa una reserva (por id de ingreso). */
function stays(entries: VisitorEntry[], reservations: ParkingReservation[], now: Date) {
  return new Map(
    entries.flatMap((entry) => {
      const stay = visitorStay(
        entry,
        reservations.find((r) => r.id === entry.reservationId),
        now,
        site.visitors.warningMinutes,
      );
      return stay ? [[entry.id, stay] as const] : [];
    }),
  );
}

/**
 * Desde cuándo leer reservas para conocer el plazo de quienes siguen dentro: la reserva que ocupa
 * una visita vencida ya terminó, así que se lee desde que entró la primera.
 */
export function reservationsFromFor(inside: VisitorEntry[], now: Date): Date {
  return new Date(Math.min(now.getTime(), ...inside.map((entry) => new Date(entry.enteredAt).getTime())));
}

/** Cuántas visitas tienen el plazo vencido o por vencer, para el aviso del personal. */
export function stayAlerts(inside: VisitorEntry[], reservations: ParkingReservation[], now: Date) {
  const all = [...stays(inside, reservations, now).values()];
  return {
    overdue: all.filter((stay) => stay.status === "overdue").length,
    soon: all.filter((stay) => stay.status === "soon").length,
  };
}

/** Cuándo cambia el plazo de quienes siguen dentro: pasa a "por vencer" y a "vencida" (para `RefreshAt`). */
export function stayChanges(inside: VisitorEntry[], reservations: ParkingReservation[], now: Date): string[] {
  return [...stays(inside, reservations, now).values()]
    .flatMap(({ endsAt }) => [endsAt.getTime() - site.visitors.warningMinutes * MINUTE, endsAt.getTime()])
    .filter((time) => time > now.getTime())
    .map((time) => new Date(time).toISOString());
}

/** Reservas vigentes de cada vivienda que cuentan para el límite (para advertir al registrar). */
export function unitLoads(units: Unit[], reservations: ParkingReservation[], now: Date): Record<string, number> {
  return Object.fromEntries(units.map((unit) => [unit.id, currentForUnit(reservations, unit.id, now).length]));
}

/**
 * "Registró: Ana Soto" o, si la salida la registró otro conserje, "Ingreso: Ana Soto · Salida: Juan Pérez".
 * Sin conserje identificado, nada (queda a nombre de Conserjería).
 */
export function conciergeLabel(
  entry: Pick<VisitorEntry, "entryConciergeId" | "exitConciergeId">,
  names: Record<string, string>,
): string | undefined {
  const entered = entry.entryConciergeId && names[entry.entryConciergeId];
  const exited = entry.exitConciergeId && names[entry.exitConciergeId];
  if (entered && (!exited || exited === entered)) return `Registró: ${entered}`;
  return [entered && `Ingreso: ${entered}`, exited && `Salida: ${exited}`].filter(Boolean).join(" · ") || undefined;
}

/** Quién lee el plazo: el personal avisa a la vivienda o a la administración; el vecino, a su visita. */
export type StayAudience = "staff" | "resident";

/**
 * Convierte los ingresos en lo que muestra la lista. `withRut`: solo para el personal. Con
 * `reservations`, agrega el plazo de cada visita (con los textos de `audience`) y ordena primero
 * las vencidas y las por vencer.
 */
export function visitorEntryItems(
  entries: VisitorEntry[],
  units: Unit[],
  now: Date,
  options: {
    withRut: boolean;
    reservations?: ParkingReservation[];
    audience?: StayAudience;
    /** Conserje de turno encendido: quién registró el ingreso y la salida (solo el personal). */
    conciergeNames?: Record<string, string>;
    /** Cómo llama el condominio al personal de la caseta (los plazos para el vecino lo nombran). */
    term?: BoothTerm;
  },
): VisitorEntryItem[] {
  const stayOf = options.reservations ? stays(entries, options.reservations, now) : new Map<string, never>();
  const sorted = entries.toSorted(
    (a, b) => stayOrder[stayOf.get(a.id)?.status ?? "ok"] - stayOrder[stayOf.get(b.id)?.status ?? "ok"],
  );
  return sorted.map((entry) => {
    const spot = site.parking.spots.find((s) => s.id === entry.spotId);
    const where = spot?.label ?? visitorParkingLabels[entry.parking];
    const plate = entry.plate ? formatPlate(entry.plate) : undefined;
    const unitLabel = units.find((unit) => unit.id === entry.unitId)?.label ?? entry.unitId;
    const name = visitorName(entry);
    return {
      id: entry.id,
      name,
      kindLabel: [visitorKindLabels[entry.kind], entry.company].filter(Boolean).join(" · "),
      unidentified: entry.unidentified,
      frequent: Boolean(entry.frequentVisitorId),
      authorized: Boolean(entry.visitorPassId),
      unitLabel,
      vehicleLabel: plate ? `${plate} · ${where}` : where,
      enteredLabel: `Entró: ${moment(entry.enteredAt, now)}`,
      exitedLabel: entry.exitedAt ? `Salió: ${moment(entry.exitedAt, now)}` : undefined,
      rutLabel: options.withRut ? formatDocument(entry) : undefined,
      stay: stayItem(stayOf.get(entry.id), now, options.audience ?? "staff", options.term ?? DEFAULT_BOOTH_TERM),
      notes: options.withRut && entry.notes ? entry.notes.split("\n") : undefined,
      conciergeLabel: options.conciergeNames && conciergeLabel(entry, options.conciergeNames),
      // * Patente y RUT con y sin separadores (o el documento extranjero): se encuentran como sea que se escriban.
      searchText: options.withRut
        ? normalizeSearch(
            [
              name,
              unitLabel,
              entry.company ?? "",
              entry.plate ?? "",
              entry.rut?.replace("-", "") ?? "",
              entry.rut ?? "",
              entry.foreignId ?? "",
            ].join(" "),
          )
        : undefined,
    };
  });
}

function stayItem(
  stay: { endsAt: Date; status: StayStatus } | undefined,
  now: Date,
  audience: StayAudience,
  term: BoothTerm,
): VisitorEntryItem["stay"] {
  if (!stay) return undefined;
  const time = localTime(stay.endsAt, site.timeZone);
  const minutes = formatDuration(Math.max(1, Math.round(Math.abs(stay.endsAt.getTime() - now.getTime()) / MINUTE)));
  const labels: Record<StayAudience, Record<StayStatus, string>> = {
    staff: {
      ok: `Plazo hasta las ${time}`,
      soon: `Vence en ${minutes} (${time}): avisa a la vivienda`,
      overdue: `Plazo vencido hace ${minutes} (${time}): avisa a la administración`,
    },
    // * El vecino es quien le avisa a su visita; más tiempo lo da conserjería.
    resident: {
      ok: `Plazo hasta las ${time}`,
      soon: boothText(`Vence en ${minutes} (${time}): si necesita más tiempo, pídelo a la conserjería`, term),
      overdue: boothText(
        `Plazo vencido hace ${minutes} (${time}): debe retirar el vehículo o pedir más tiempo a la conserjería`,
        term,
      ),
    },
  };
  return { status: stay.status, label: labels[audience][stay.status] };
}

/** "18:00" o, si un permiso por obra lo ocupa día y noche, "el fin de la obra". */
function busyUntil(reservation: ParkingReservation): string {
  const time = localTime(new Date(reservation.endsAt), site.timeZone);
  return reservation.permitId && time === "00:00" ? "el fin de la obra" : time;
}

/**
 * Estado de cada estacionamiento de visitas ahora, para el formulario de ingreso: qué viviendas lo
 * tienen reservado (en curso o por empezar) y, si está ocupado, hasta qué hora.
 */
export function spotOptions(reservations: ParkingReservation[], now: Date, inside: VisitorEntry[]): SpotOption[] {
  const soon = now.getTime() + EARLY_ARRIVAL_MINUTES * MINUTE;
  // * Una visita pasada de plazo sigue ocupando su estacionamiento hasta que se registre su salida.
  const overstayed = new Set(overstaySlots(inside, reservations, now).map((slot) => slot.spotId));
  return site.parking.spots.map((spot) => {
    const active = reservations.filter((r) => !r.cancelledAt && r.spotId === spot.id && new Date(r.endsAt) > now);
    const current = active.find((r) => new Date(r.startsAt) <= now);
    return {
      value: spot.id,
      label: spot.label,
      // * El de un permiso por obra lo usa el auto de la casa, no sus visitas.
      reservedFor: active.filter((r) => !r.permitId && new Date(r.startsAt).getTime() <= soon).map((r) => r.unitId),
      busyUntil: current && busyUntil(current),
      overstayed: overstayed.has(spot.id),
      accessible: spot.accessible,
    };
  });
}
