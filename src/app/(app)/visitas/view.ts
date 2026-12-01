import { site } from "@/lib/site";
import { formatMoment, localTime } from "@/lib/datetime";
import { formatPlate } from "@/lib/plate";
import { formatRut } from "@/lib/rut";
import { EARLY_ARRIVAL_MINUTES, normalizeSearch, visitorKindLabels, visitorParkingLabels } from "@/lib/visitors";
import type { ParkingReservation, Unit, VisitorEntry } from "@/types/content";
import type { SpotOption } from "@/components/visitors/VisitorEntryForm";
import type { VisitorEntryItem } from "@/components/visitors/VisitorEntryList";

const moment = (iso: string, now: Date) => formatMoment(new Date(iso), now, site.locale, site.timeZone);

/** Convierte los ingresos en lo que muestra la lista. `withRut`: solo para el personal. */
export function visitorEntryItems(
  entries: VisitorEntry[],
  units: Unit[],
  now: Date,
  options: { withRut: boolean },
): VisitorEntryItem[] {
  return entries.map((entry) => {
    const spot = site.parking.spots.find((s) => s.id === entry.spotId);
    const where = spot?.label ?? visitorParkingLabels[entry.parking];
    const plate = entry.plate ? formatPlate(entry.plate) : undefined;
    const unitLabel = units.find((unit) => unit.id === entry.unitId)?.label ?? entry.unitId;
    const name = `${entry.firstName} ${entry.lastName}`;
    return {
      id: entry.id,
      name,
      kindLabel: visitorKindLabels[entry.kind],
      unitLabel,
      vehicleLabel: plate ? `${plate} · ${where}` : where,
      enteredLabel: `Entró: ${moment(entry.enteredAt, now)}`,
      exitedLabel: entry.exitedAt ? `Salió: ${moment(entry.exitedAt, now)}` : undefined,
      rutLabel: options.withRut ? formatRut(entry.rut) : undefined,
      // * Patente y RUT con y sin separadores: se encuentran como sea que se escriban.
      searchText: options.withRut
        ? normalizeSearch([name, unitLabel, entry.plate ?? "", entry.rut.replace("-", ""), entry.rut].join(" "))
        : undefined,
    };
  });
}

const MINUTE = 60_000;

/**
 * Estado de cada estacionamiento de visitas ahora, para el formulario de ingreso: qué viviendas lo
 * tienen reservado (en curso o por empezar) y, si está ocupado, hasta qué hora.
 */
export function spotOptions(reservations: ParkingReservation[], now: Date): SpotOption[] {
  const soon = now.getTime() + EARLY_ARRIVAL_MINUTES * MINUTE;
  return site.parking.spots.map((spot) => {
    const active = reservations.filter((r) => !r.cancelledAt && r.spotId === spot.id && new Date(r.endsAt) > now);
    const current = active.find((r) => new Date(r.startsAt) <= now);
    return {
      value: spot.id,
      label: spot.label,
      reservedFor: active.filter((r) => new Date(r.startsAt).getTime() <= soon).map((r) => r.unitId),
      busyUntil: current ? localTime(new Date(current.endsAt), site.timeZone) : undefined,
    };
  });
}
