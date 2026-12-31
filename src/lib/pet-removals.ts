import type { Pet, PetRemovalOutcome, PetRemovalReason } from "@/types/content";
import { can } from "@/lib/roles";
import { petAccess, type PetViewer } from "@/lib/pets";

/**
 * * Baja con autorización: las mascotas que registró la administración (o en las que lo activó) no las saca del censo su
 * * casa por su cuenta. La pide con un motivo y la administración responde. Las mismas reglas de request_pet_removal()
 * * y review_pet_removal() en la base.
 */

export const petRemovalReasons: Record<PetRemovalReason, string> = {
  died: "Murió",
  rehomed: "Se fue a otro hogar",
  "not-ours": "No es nuestra",
  other: "Otro",
};

export const petRemovalOutcomeLabels: Record<PetRemovalOutcome, string> = {
  approved: "Autorizada",
  rejected: "No autorizada",
  inactive: "Salió del censo",
};

export const MAX_PET_REMOVAL_TEXT = 200;

/** Cómo la saca del censo quien mira: directo, pidiéndolo a la administración o de ninguna forma. */
export function petRemovalMode(
  viewer: PetViewer,
  pet: Pick<Pet, "unitId" | "active" | "lostAt" | "managed">,
): "direct" | "request" | undefined {
  if (!pet.active || !petAccess(viewer, pet).manage) return undefined;
  return pet.managed && !can(viewer, "pets:manage-any") ? "request" : "direct";
}

const tooLong = `Como máximo ${MAX_PET_REMOVAL_TEXT} caracteres.`;

export type PetRemovalInput = { reason: PetRemovalReason; note?: string };

export function parsePetRemoval(fields: {
  reason: string;
  note: string;
}): { ok: true; input: PetRemovalInput } | { ok: false; message: string } {
  if (!Object.hasOwn(petRemovalReasons, fields.reason)) return { ok: false, message: "Elige un motivo." };
  const reason = fields.reason as PetRemovalReason;
  const note = fields.note.trim();
  if (note.length > MAX_PET_REMOVAL_TEXT) return { ok: false, message: tooLong };
  if (reason === "other" && !note) return { ok: false, message: "Escribe el motivo." };
  return { ok: true, input: { reason, note: note || undefined } };
}

/** La respuesta: autorizarla no lleva texto; no autorizarla, el porqué. */
export function parsePetRemovalReply(fields: {
  approve: boolean;
  reply: string;
}): { ok: true; reply?: string } | { ok: false; message: string } {
  const reply = fields.reply.trim();
  if (fields.approve) return { ok: true };
  if (!reply) return { ok: false, message: "Escribe por qué no se autoriza." };
  return reply.length > MAX_PET_REMOVAL_TEXT ? { ok: false, message: tooLong } : { ok: true, reply };
}
