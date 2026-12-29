import { activeSite, activeSiteId } from "@/sites";
import type { ChangeResult } from "@/lib/store/types";

export const { config } = activeSite;
export const communityId = activeSiteId;

// * Postgres devuelve "2026-12-01 16:00:00+00"; la app trabaja con ISO en UTC ("…Z").
export const iso = (value: string) => new Date(value).toISOString();

// * La base acepta solo "male" o "female" (o nada: el nombre neutro del cargo).
export const toCommitteeForm = (value: string | null | undefined) =>
  value === "male" || value === "female" ? value : undefined;

export const notAllowed: ChangeResult = { ok: false, message: "No se encontró o no tienes permiso para cambiarlo." };
