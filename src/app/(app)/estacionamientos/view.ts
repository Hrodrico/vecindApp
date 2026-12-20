import { site } from "@/lib/site";
import { dayLabel, formatRange, localDate, localTime } from "@/lib/datetime";
import { spotLight, spotStatus } from "@/lib/parking";
import { formatPlate } from "@/lib/plate";
import { passFullDay } from "@/lib/visitor-passes";
import { shortName } from "@/lib/wall";
import { permitActive, permitDaysLabel, permitExtensionDays, permitScheduleLabels } from "@/lib/work-permits";
import type { ParkingReservation, Resident, Unit, WorkPermit } from "@/types/content";
import type { AllReservationsItem } from "@/components/parking/AllReservationsList";
import type { ReservationListItem } from "@/components/parking/ReservationList";
import type { SpotGridItem } from "@/components/parking/SpotGrid";
import type { WorkPermitItem } from "@/components/parking/WorkPermitCard";

/** Convierte las reservas en lo que muestran los componentes (textos en la zona del condominio). */

export const spotLabel = (spotId: string) => site.parking.spots.find((spot) => spot.id === spotId)?.label ?? spotId;

/** "lunes, 14 de diciembre": para los correos, que se leen otro día. */
export const fullDay = (date: string) => passFullDay(date, site.locale);

/** Los que elige la vivienda para una obra: los de personas con discapacidad, solo si se los da la administración. */
export const ownPermitSpots = () => site.parking.spots.filter((spot) => !spot.accessible);

export const unitLimitMessage = (maxActivePerUnit: number) =>
  `Tu vivienda ya tiene ${maxActivePerUnit} reservas vigentes y el permiso cuenta como una. Cancela una para registrarlo.`;

/** Permisos vigentes y por empezar. */
export const activePermits = (permits: WorkPermit[], now: Date) =>
  permits.filter((permit) => permitActive(permit, localDate(now, site.timeZone)));

/** Permiso → su tarjeta. `units`: solo para el personal, que ve los de todas las viviendas. */
export function workPermitItem(permit: WorkPermit, now: Date, units?: Unit[]): WorkPermitItem {
  const today = localDate(now, site.timeZone);
  const unit = units && (units.find((item) => item.id === permit.unitId)?.label ?? permit.unitId);
  return {
    id: permit.id,
    title: [unit, spotLabel(permit.spotId)].filter(Boolean).join(" · "),
    daysLabel: permitDaysLabel(permit, today, site.locale),
    scheduleLabel: permitScheduleLabels[permit.schedule].label,
    plateLabel: formatPlate(permit.plate),
    description: permit.description,
    started: permit.startsOn <= today,
    extendDays: permitExtensionDays(permit).map((date) => ({
      value: date,
      label: dayLabel(date, today, site.locale),
    })),
  };
}

/** `residents`: solo en la ocupación, para mostrar además quién reservó. `permits`: los por obra, con su patente. */
export function spotGridItems(
  reservations: ParkingReservation[],
  units: Unit[],
  now: Date,
  residents?: Resident[],
  permits: WorkPermit[] = [],
): SpotGridItem[] {
  const unitLabel = (id: string) => units.find((unit) => unit.id === id)?.label ?? id;
  const residentName = (id: string) => {
    const resident = residents?.find((item) => item.id === id);
    return resident && shortName(resident.name);
  };
  const occupiedDetail = (current: ParkingReservation) => {
    const permit = current.permitId && permits.find((item) => item.id === current.permitId);
    const time = localTime(new Date(current.endsAt), site.timeZone);
    if (!permit)
      return [`Hasta ${time}`, unitLabel(current.unitId), residentName(current.residentId)].filter(
        (line): line is string => Boolean(line),
      );
    const lastDay = dayLabel(permit.endsOn, localDate(now, site.timeZone), site.locale).toLowerCase();
    return [
      `Hasta ${permit.schedule === "all-day" ? lastDay : time}`,
      "Obra",
      unitLabel(permit.unitId),
      formatPlate(permit.plate),
    ];
  };
  return site.parking.spots.map((spot) => {
    const status = spotStatus(spot.id, reservations, now);
    const detail =
      status.state === "occupied"
        ? occupiedDetail(status.current)
        : status.next
          ? [`Próxima: ${nextStart(new Date(status.next.startsAt), now)}`]
          : undefined;
    return {
      id: spot.id,
      shortLabel: spot.id,
      label: spot.label,
      accessible: spot.accessible,
      state: spotLight(status, now),
      detail,
    };
  });
}

/** Inicio de la próxima reserva, corto para la tarjeta: "10:00" hoy o "Mañana, 10:00". */
function nextStart(startsAt: Date, now: Date): string {
  const day = localDate(startsAt, site.timeZone);
  const today = localDate(now, site.timeZone);
  const time = localTime(startsAt, site.timeZone);
  return day === today ? time : `${dayLabel(day, today, site.locale)}, ${time}`;
}

/** Sin los horarios de un permiso por obra, que se muestra aparte, entero (`workPermitItem`). */
export function reservationListItems(reservations: ParkingReservation[], now: Date): ReservationListItem[] {
  return reservations.filter(isOwnReservation).map((r) => {
    const startsAt = new Date(r.startsAt);
    return {
      id: r.id,
      spotLabel: spotLabel(r.spotId),
      rangeLabel: formatRange(startsAt, new Date(r.endsAt), now, site.locale, site.timeZone),
      ongoing: startsAt <= now,
    };
  });
}

const isOwnReservation = (reservation: ParkingReservation) => !reservation.permitId;

/** Un permiso por obra en la lista de reservas del inicio: "Permiso por obra · Hoy – dom 27 dic". */
export function permitListItem(permit: WorkPermit, now: Date): ReservationListItem {
  const { id, title, daysLabel, started } = workPermitItem(permit, now);
  return { id, spotLabel: title, rangeLabel: `Permiso por obra · ${daysLabel}`, ongoing: started };
}

/** Reservas de todas las viviendas con quién las hizo, para conserjería y administración. Los permisos van aparte. */
export function allReservationsItems(
  reservations: ParkingReservation[],
  units: Unit[],
  residents: Resident[],
  now: Date,
): AllReservationsItem[] {
  return reservations.filter(isOwnReservation).map((r) => {
    const resident = residents.find((item) => item.id === r.residentId);
    const startsAt = new Date(r.startsAt);
    const endsAt = new Date(r.endsAt);
    return {
      id: r.id,
      spotLabel: spotLabel(r.spotId),
      unitLabel: units.find((unit) => unit.id === r.unitId)?.label ?? r.unitId,
      residentName: resident ? shortName(resident.name) : "Residente sin registro",
      rangeLabel: formatRange(startsAt, endsAt, now, site.locale, site.timeZone),
      status: endsAt <= now ? "finished" : startsAt <= now ? "ongoing" : "upcoming",
    };
  });
}
