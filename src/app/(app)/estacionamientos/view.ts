import { site } from "@/lib/site";
import { dayLabel, formatRange, localDate, localTime } from "@/lib/datetime";
import { spotLight, spotStatus } from "@/lib/parking";
import { shortName } from "@/lib/wall";
import type { ParkingReservation, Resident, Unit } from "@/types/content";
import type { AllReservationsItem } from "@/components/parking/AllReservationsList";
import type { ReservationListItem } from "@/components/parking/ReservationList";
import type { SpotGridItem } from "@/components/parking/SpotGrid";

/** Convierte las reservas en lo que muestran los componentes (textos en la zona del condominio). */

/** `residents`: solo en la ocupación, para mostrar además quién reservó. */
export function spotGridItems(
  reservations: ParkingReservation[],
  units: Unit[],
  now: Date,
  residents?: Resident[],
): SpotGridItem[] {
  const unitLabel = (id: string) => units.find((unit) => unit.id === id)?.label ?? id;
  const residentName = (id: string) => {
    const resident = residents?.find((item) => item.id === id);
    return resident && shortName(resident.name);
  };
  return site.parking.spots.map((spot) => {
    const status = spotStatus(spot.id, reservations, now);
    const detail =
      status.state === "occupied"
        ? [
            `Hasta ${localTime(new Date(status.current.endsAt), site.timeZone)}`,
            unitLabel(status.current.unitId),
            residentName(status.current.residentId),
          ].filter((line): line is string => Boolean(line))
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

export function reservationListItems(reservations: ParkingReservation[], now: Date): ReservationListItem[] {
  return reservations.map((r) => {
    const startsAt = new Date(r.startsAt);
    return {
      id: r.id,
      spotLabel: site.parking.spots.find((spot) => spot.id === r.spotId)?.label ?? r.spotId,
      rangeLabel: formatRange(startsAt, new Date(r.endsAt), now, site.locale, site.timeZone),
      ongoing: startsAt <= now,
    };
  });
}

/** Reservas de todas las viviendas con quién las hizo, para conserjería y administración. */
export function allReservationsItems(
  reservations: ParkingReservation[],
  units: Unit[],
  residents: Resident[],
  now: Date,
): AllReservationsItem[] {
  return reservations.map((r) => {
    const resident = residents.find((item) => item.id === r.residentId);
    const startsAt = new Date(r.startsAt);
    const endsAt = new Date(r.endsAt);
    return {
      id: r.id,
      spotLabel: site.parking.spots.find((spot) => spot.id === r.spotId)?.label ?? r.spotId,
      unitLabel: units.find((unit) => unit.id === r.unitId)?.label ?? r.unitId,
      residentName: resident ? shortName(resident.name) : "Residente sin registro",
      rangeLabel: formatRange(startsAt, endsAt, now, site.locale, site.timeZone),
      status: endsAt <= now ? "finished" : startsAt <= now ? "ongoing" : "upcoming",
    };
  });
}
