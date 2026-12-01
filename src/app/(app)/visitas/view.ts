import { site } from "@/lib/site";
import { dayLabel, localDate, localTime } from "@/lib/datetime";
import { formatRut } from "@/lib/rut";
import { visitorKindLabels, visitorParkingLabels } from "@/lib/visitors";
import type { Unit, VisitorEntry } from "@/types/content";
import type { VisitorEntryItem } from "@/components/visitors/VisitorEntryList";

/** "Hoy, 10:15" o "lun 1 dic, 09:00", en la zona horaria del condominio. */
function moment(iso: string, now: Date): string {
  const date = new Date(iso);
  const day = dayLabel(localDate(date, site.timeZone), localDate(now, site.timeZone), site.locale);
  return `${day}, ${localTime(date, site.timeZone)}`;
}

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
    return {
      id: entry.id,
      name: `${entry.firstName} ${entry.lastName}`,
      kindLabel: visitorKindLabels[entry.kind],
      unitLabel: units.find((unit) => unit.id === entry.unitId)?.label ?? entry.unitId,
      vehicleLabel: entry.plate ? `${entry.plate} · ${where}` : where,
      enteredLabel: `Entró: ${moment(entry.enteredAt, now)}`,
      exitedLabel: entry.exitedAt ? `Salió: ${moment(entry.exitedAt, now)}` : undefined,
      rutLabel: options.withRut ? formatRut(entry.rut) : undefined,
    };
  });
}
