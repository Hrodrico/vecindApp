import type { PetNotice, PetNoticeAnswer, PetNoticeOutcome, PetNoticeReason, PetSpecies } from "@/types/content";

/**
 * * Avisos a la casa de una mascota: reglas puras y textos. Los envía el personal y le llegan solo a su vivienda.
 * ! Ningún texto dice ni insinúa que avisó un vecino: evita roces entre residentes.
 */

type ReasonText = {
  /** Como lo elige el personal. */
  label: string;
  /** Lo que lee la casa. Sin género: la mascota puede ser macho o hembra. */
  title: (name: string) => string;
  body: string;
  /** Con qué cierra la casa el aviso; sin él, lo cierra la caseta. */
  closeLabel?: string;
  /** La casa puede responder que va a buscarla. */
  onWay: boolean;
};

export const petNoticeReasons: Record<PetNoticeReason, ReasonText> = {
  loose: {
    label: "Anda suelta",
    title: (name) => `Vieron a ${name} fuera de casa`,
    body: "Por favor, ve a buscar a tu mascota",
    closeLabel: "Ya está en casa",
    onWay: true,
  },
  held: {
    label: "La tenemos en la conserjería",
    title: (name) => `Tenemos a ${name} en la conserjería`,
    body: "Pasa a buscar a tu mascota cuando puedas",
    onWay: true,
  },
  leash: {
    label: "Sin correa",
    title: (name) => `${name} andaba sin correa`,
    body: "En los espacios comunes las mascotas circulan con correa, también los cachorros. Hay niños y vecinos que les tienen miedo. Gracias por ayudarnos a cuidar la convivencia",
    closeLabel: "Entendido",
    onWay: false,
  },
  waste: {
    label: "Dejó fecas",
    title: (name) => `Vieron a ${name} dejar fecas`,
    body: "¿Puedes ir a limpiar, por favor?",
    closeLabel: "Ya limpié",
    onWay: false,
  },
  trespass: {
    label: "Entró a una casa o un auto",
    title: (name) => `${name} entró a un espacio privado`,
    body: "Es de otro residente. Por favor, ayúdanos a que no ande sin supervisión",
    closeLabel: "Entendido",
    onWay: false,
  },
  other: {
    label: "Otro",
    title: (name) => `Aviso sobre ${name}`,
    body: "",
    closeLabel: "Entendido",
    onWay: false,
  },
};

export const MAX_PET_NOTICE_NOTE = 200;

/** Respuesta a quien pregunta quién avisó; se la recuerda al personal en cada aviso. */
export const PET_NOTICE_DISCRETION =
  "No digas que avisó un vecino ni des pistas. Si preguntan: “La conserjería informa por el reglamento, no entregamos más información”.";

/** Los motivos que se ofrecen: la correa es solo para los perros. */
export function petNoticeReasonsFor(species: PetSpecies): PetNoticeReason[] {
  const reasons = Object.keys(petNoticeReasons) as PetNoticeReason[];
  return reasons.filter((reason) => reason !== "leash" || species === "dog");
}

/** "Pasa a buscarla." y la nota, cada una con su punto. */
const sentences = (...parts: (string | undefined | null)[]) =>
  parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .map((part) => (/[.!?…]$/.test(part) ? part : `${part}.`))
    .join(" ");

/** Lo que lee la casa en la campana, en su inicio y en el mensaje de WhatsApp. */
export function petNoticeText({
  reason,
  name,
  note,
}: {
  reason: PetNoticeReason;
  name: string;
  note?: string | null;
}): {
  title: string;
  body: string;
} {
  const text = petNoticeReasons[reason];
  return { title: text.title(name), body: sentences(note, text.body) };
}

/** Mensaje de WhatsApp a un titular; lo envía el conserje desde su teléfono. */
export function petNoticeMessage(personName: string, notice: Parameters<typeof petNoticeText>[0]): string {
  const { title, body } = petNoticeText(notice);
  return `Hola ${personName.split(" ")[0]}, te escribimos de la conserjería. ${sentences(title, body)} ¡Gracias!`;
}

export type PetNoticeInput = { reason: PetNoticeReason; note?: string };

export function parsePetNotice(
  fields: { reason: string; note: string; seen?: boolean },
  species: PetSpecies,
): { ok: true; input: PetNoticeInput } | { ok: false; message: string } {
  const reason = petNoticeReasonsFor(species).find((option) => option === fields.reason);
  if (!reason) return { ok: false, message: "Elige qué pasó." };
  // * Una sospecha no se le avisa a ninguna casa: con los gatos casi nunca se sabe de quién son las fecas.
  if (reason === "waste" && !fields.seen)
    return { ok: false, message: "Avisa al responsable solo si alguien vio a la mascota o hay cámara." };
  const note = fields.note.trim();
  if (note.length > MAX_PET_NOTICE_NOTE)
    return { ok: false, message: `Como máximo ${MAX_PET_NOTICE_NOTE} caracteres.` };
  if (reason === "other" && !note) return { ok: false, message: "Escribe qué pasó." };
  return { ok: true, input: { reason, note: note || undefined } };
}

/** Lo que puede responder la casa (la misma regla de answer_pet_notice() en la base). */
export function petNoticeAnswers(notice: Pick<PetNotice, "reason" | "onWayName">): PetNoticeAnswer[] {
  const { onWay, closeLabel } = petNoticeReasons[notice.reason];
  const answers: PetNoticeAnswer[] = [];
  if (onWay && !notice.onWayName) answers.push("on-way");
  if (closeLabel) answers.push("resolved");
  answers.push("not-ours");
  return answers;
}

export const petNoticeAnswerLabel = (answer: PetNoticeAnswer, reason: PetNoticeReason): string =>
  answer === "on-way"
    ? "Voy en camino"
    : answer === "resolved"
      ? (petNoticeReasons[reason].closeLabel ?? "Listo")
      : "No es la mía";

export const isPetNoticeAnswer = (value: string): value is PetNoticeAnswer =>
  value === "on-way" || value === "resolved" || value === "not-ours";

/** Cómo terminó, en el historial de la administración. */
export const petNoticeOutcomeLabels: Record<PetNoticeOutcome, string> = {
  resolved: "Respondió la casa",
  "not-ours": "Dijeron que no es la suya",
  closed: "Lo cerró el personal",
  replaced: "Se envió otro aviso",
  lost: "Se reportó perdida",
  inactive: "Se dio de baja",
  expired: "Sin respuesta en una semana",
};
