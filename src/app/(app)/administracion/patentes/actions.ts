"use server";

import { refresh, revalidatePath } from "next/cache";
import { addVehicle, deleteVehicle, getEnabledFeatures, getUnits, getVehicles, type ChangeResult } from "@/lib/data";
import { plateSchema } from "@/lib/form-schemas";
import { formatPlate } from "@/lib/plate";
import { canManagePlates } from "@/lib/residents";
import { getSession } from "@/lib/session";
import type { ResidentFormState } from "@/components/residents/types";
import { NEIGHBORS_HREF } from "../vecinos/view";
import { PLATES_HREF } from "./view";

/**
 * * Patentes de cualquier vivienda: la administración y el super administrador, y el comité si la
 * * administración encendió "El comité edita patentes". Con Supabase, RLS lo vuelve a exigir.
 */

const forbidden: ResidentFormState = { status: "error", message: "Tu perfil no puede cambiar patentes." };

async function allowed(): Promise<boolean> {
  const [{ resident }, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  return canManagePlates(resident.role, features);
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

function done(result: ChangeResult, message: string): ResidentFormState {
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(PLATES_HREF);
  revalidatePath(NEIGHBORS_HREF, "layout");
  refresh();
  return { status: "success", message };
}

export async function addPlateAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  if (!(await allowed())) return forbidden;
  const unit = (await getUnits()).find((u) => u.id === field(formData, "unitId"));
  if (!unit) return { status: "error", message: "La vivienda no existe." };
  const plate = plateSchema(formData.get("foreign") === "on").safeParse(field(formData, "plate"));
  if (!plate.success) return { status: "error", message: plate.error.issues[0]?.message ?? "La patente no es válida." };
  return done(await addVehicle(unit.id, plate.data), `Patente ${formatPlate(plate.data)} agregada a ${unit.label}.`);
}

export async function deletePlateAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  if (!(await allowed())) return forbidden;
  const [units, vehicles] = await Promise.all([getUnits(), getVehicles()]);
  const vehicle = vehicles.find((v) => v.id === field(formData, "vehicleId") && v.unitId === field(formData, "unitId"));
  if (!vehicle) return { status: "error", message: "La patente ya no existe." };
  const unit = units.find((u) => u.id === vehicle.unitId);
  return done(
    await deleteVehicle(vehicle.id),
    `Patente ${formatPlate(vehicle.plate)} quitada${unit ? ` de ${unit.label}` : ""}.`,
  );
}
