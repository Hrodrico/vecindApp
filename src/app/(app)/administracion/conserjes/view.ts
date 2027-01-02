import { conciergeKindLabels, conciergeName, conciergeStatusLabels, sortConcierges } from "@/lib/concierges";
import { formatMoment } from "@/lib/datetime";
import { formatRut } from "@/lib/rut";
import { site } from "@/lib/site";
import type { Concierge } from "@/types/content";
import type { ReplacementNotice } from "@/components/concierge/ReplacementNoticeForm";
import type { ConciergeItem } from "@/components/concierge/ConciergeCard";
import { CONCIERGE_SHIFTS_HREF, moduleHrefs } from "@/lib/navigation";
import { conciergeCardHref, conciergePhotoSrc } from "../../conserjes/view";

/** Convierte los conserjes en lo que muestran las tarjetas de la gestión. */

function pinLabel(concierge: Concierge, now: Date): string {
  if (concierge.lockedUntil)
    return `PIN bloqueado por intentos fallidos hasta ${formatMoment(new Date(concierge.lockedUntil), now, site.locale, site.timeZone)}`;
  return concierge.hasPin ? "Tiene PIN" : "Sin PIN: lo crea en su próximo turno";
}

/** Qué más puede hacer este perfil con cada conserje. */
export type ConciergeAccess = {
  fingerprint?: boolean;
  /** Ver sus turnos y su ficha completa: solo la administración. */
  shifts?: boolean;
  /** Publicar un aviso que lo presente a los vecinos. */
  announce?: Omit<ReplacementNotice, "action">;
};

/** El aviso que presenta a un conserje, con el texto escrito y su ficha adjunta. */
const NEW_ANNOUNCEMENT_HREF = `${moduleHrefs.announcements}/nuevo`;
export const announceConciergeHref = (id: string) => `${NEW_ANNOUNCEMENT_HREF}?conserje=${id}`;

/** Un titular se presenta sin fechas: su aviso es un enlace. El de un reemplazo pide antes cuándo atiende. */
function conciergeLinks(
  { id, status, kind }: Concierge,
  { shifts, announce }: ConciergeAccess,
): ConciergeItem["links"] {
  const approved = status === "approved";
  return [
    ...(shifts ? [{ id: "shifts", label: "Ver turnos", href: `${CONCIERGE_SHIFTS_HREF}?conserje=${id}` }] : []),
    ...(approved && announce && kind === "regular"
      ? [{ id: "announce", label: "Avisar a la comunidad", href: announceConciergeHref(id) }]
      : []),
    ...(approved
      ? [{ id: "card", label: "Ficha para vecinos (PDF)", href: conciergeCardHref(id), download: true }]
      : []),
    ...(shifts
      ? [{ id: "full-card", label: "Ficha completa (PDF)", href: conciergeCardHref(id, true), download: true }]
      : []),
  ];
}

export function conciergeItems(concierges: Concierge[], now: Date, access: ConciergeAccess = {}): ConciergeItem[] {
  return sortConcierges(concierges).map((concierge) => ({
    id: concierge.id,
    name: conciergeName(concierge),
    rutLabel: formatRut(concierge.rut),
    fields: { rut: formatRut(concierge.rut), firstName: concierge.firstName, lastName: concierge.lastName },
    status: concierge.status,
    statusLabel: conciergeStatusLabels[concierge.status],
    kind: concierge.kind,
    kindLabel: conciergeKindLabels[concierge.kind],
    photoSrc: conciergePhotoSrc(concierge.id, concierge.photo),
    pinLabel: pinLabel(concierge, now),
    hasPin: concierge.hasPin,
    // * La huella solo se menciona con la sección encendida o si la tiene (se puede quitar aunque esté apagada).
    passkeyLabel: concierge.hasPasskey
      ? "Con huella"
      : access.fingerprint
        ? "Sin huella: la registra después de su PIN"
        : undefined,
    hasPasskey: concierge.hasPasskey,
    links: conciergeLinks(concierge, access),
    replacementNotice:
      access.announce && concierge.status === "approved" && concierge.kind === "replacement"
        ? { action: NEW_ANNOUNCEMENT_HREF, ...access.announce }
        : undefined,
  }));
}
