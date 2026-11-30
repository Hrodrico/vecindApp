import { site } from "@/lib/site";
import { formatRange, localTime } from "@/lib/datetime";
import { spotStatus } from "@/lib/parking";
import type { ParkingReservation, Unit } from "@/types/content";
import type { ReservationListItem } from "@/components/parking/ReservationList";
import type { SpotGridItem } from "@/components/parking/SpotGrid";

/** Convierte las reservas en lo que muestran los componentes (textos en la zona del condominio). */

export function spotGridItems(reservations: ParkingReservation[], units: Unit[], now: Date): SpotGridItem[] {
  const unitLabel = (id: string) => units.find((unit) => unit.id === id)?.label ?? id;
  return site.parking.spots.map((spot) => {
    const status = spotStatus(spot.id, reservations, now);
    const detail =
      status.state === "occupied"
        ? `Hasta ${localTime(new Date(status.current.endsAt), site.timeZone)} · ${unitLabel(status.current.unitId)}`
        : status.next
          ? `Próxima: ${formatRange(new Date(status.next.startsAt), new Date(status.next.endsAt), now, site.locale, site.timeZone)}`
          : undefined;
    return {
      id: spot.id,
      shortLabel: spot.id,
      label: spot.label,
      accessible: spot.accessible,
      occupied: status.state === "occupied",
      detail,
    };
  });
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
