import { formatPlate } from "@/lib/plate";
import { plateSearchText, type PlateUnit } from "@/lib/residents";
import type { PlateUnitItem } from "@/components/residents/PlateDirectory";

/** Dirección de las patentes por vivienda (comité habilitado, administración y super administrador). */
export const PLATES_HREF = "/administracion/patentes";

export function plateUnitItems(units: PlateUnit[]): PlateUnitItem[] {
  return units.map((item) => ({
    id: item.unit.id,
    label: item.unit.label,
    names: item.names,
    plates: item.vehicles.map((vehicle) => ({ value: vehicle.id, label: formatPlate(vehicle.plate) })),
    searchText: plateSearchText(item),
  }));
}
