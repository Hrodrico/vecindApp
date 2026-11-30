import type { Resident, Unit } from "@/types/content";

/**
 * ! Datos ficticios solo para el modo demo (sin login ni base de datos). Las viviendas y
 * ! residentes reales vendrán de la base de datos; no publicar estos datos como reales.
 */
export const units: Unit[] = Array.from({ length: 50 }, (_, i) => ({
  id: `casa-${i + 1}`,
  label: `Casa ${i + 1}`,
}));

export const residents: Resident[] = units.map((unit, i) => ({
  id: `vecino-${i + 1}`,
  name: `Vecino demo ${i + 1}`,
  email: `vecino${i + 1}@demo.invalid`,
  unitId: unit.id,
  // * En el modo demo el perfil se elige con el selector del header (cookie demo_role).
  role: "resident",
}));
