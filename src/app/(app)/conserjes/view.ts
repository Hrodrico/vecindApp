import { boothText, type BoothTerm } from "@/lib/booth-terms";
import { localTime } from "@/lib/datetime";
import { replacementQuery, type ReplacementPeriod } from "@/lib/replacement";
import { site } from "@/lib/site";
import type { ConciergeKind, ConciergeOnDuty } from "@/types/content";
import type { OnDutyItem } from "@/components/concierge/OnDutyCard";

/** La foto se guarda en el navegador para siempre: la versión hace que una foto nueva se pida de nuevo. */
export const conciergePhotoSrc = (id: string, photo: string | null): string | undefined =>
  photo ? `/conserjes/fotos/${id}?v=${photo}` : undefined;

/** `?completa=1`: la ficha con RUT, estado y turnos, para la administración. */
export const FULL_CARD_PARAM = "completa";
/** La ficha en PDF para los vecinos (sin RUT) o la completa. */
export const conciergeCardHref = (id: string, full = false) =>
  `/conserjes/ficha/${id}${full ? `?${FULL_CARD_PARAM}=1` : ""}`;
/** La de los vecinos, con los días y el turno del reemplazo. */
export const replacementCardHref = (id: string, period: ReplacementPeriod) =>
  `${conciergeCardHref(id)}?${replacementQuery(period)}`;

/** Su cargo, como lo leen los vecinos. */
export const conciergeRole = (kind: ConciergeKind, term: BoothTerm): string =>
  boothText(kind === "replacement" ? "Conserje de reemplazo" : "Conserje", term);

/** Quién está en la caseta, como lo ven los vecinos. */
export function onDutyItems(onDuty: ConciergeOnDuty[], term: BoothTerm): OnDutyItem[] {
  return onDuty.map(({ id, firstName, kind, photo, until }) => ({
    id,
    name: firstName,
    roleLabel: conciergeRole(kind, term),
    photoSrc: conciergePhotoSrc(id, photo),
    onDuty: until !== null,
    detail: until ? `De turno hasta las ${localTime(new Date(until), site.timeZone)}` : "Ya terminó su turno de hoy",
  }));
}

/** Cuándo cambia la tarjeta sola: al terminar cada turno. */
export const onDutyChanges = (onDuty: ConciergeOnDuty[]): string[] =>
  onDuty.flatMap(({ until }) => (until ? [until] : []));
