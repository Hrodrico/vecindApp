import { boothText, type BoothTerm } from "@/lib/booth-terms";
import { localTime } from "@/lib/datetime";
import { site } from "@/lib/site";
import type { ConciergeOnDuty } from "@/types/content";
import type { OnDutyItem } from "@/components/concierge/OnDutyCard";

/** La foto se guarda en el navegador para siempre: la versión hace que una foto nueva se pida de nuevo. */
export const conciergePhotoSrc = (id: string, photo: string | null): string | undefined =>
  photo ? `/conserjes/fotos/${id}?v=${photo}` : undefined;

/** Quién está en la caseta, como lo ven los vecinos. */
export function onDutyItems(onDuty: ConciergeOnDuty[], term: BoothTerm): OnDutyItem[] {
  return onDuty.map(({ id, firstName, kind, photo, until }) => ({
    id,
    name: firstName,
    roleLabel: boothText(kind === "replacement" ? "Conserje de reemplazo" : "Conserje", term),
    photoSrc: conciergePhotoSrc(id, photo),
    onDuty: until !== null,
    detail: until ? `De turno hasta las ${localTime(new Date(until), site.timeZone)}` : "Ya terminó su turno de hoy",
  }));
}

/** Cuándo cambia la tarjeta sola: al terminar cada turno. */
export const onDutyChanges = (onDuty: ConciergeOnDuty[]): string[] =>
  onDuty.flatMap(({ until }) => (until ? [until] : []));
