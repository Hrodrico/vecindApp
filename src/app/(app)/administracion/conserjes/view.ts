import { conciergeName, conciergeStatusLabels, sortConcierges } from "@/lib/concierges";
import { formatMoment } from "@/lib/datetime";
import { formatRut } from "@/lib/rut";
import { site } from "@/lib/site";
import type { Concierge } from "@/types/content";
import type { ConciergeItem } from "@/components/concierge/ConciergeCard";

/** Convierte los conserjes en lo que muestran las tarjetas de la gestión. */

function pinLabel(concierge: Concierge, now: Date): string {
  if (concierge.lockedUntil)
    return `PIN bloqueado por intentos fallidos hasta ${formatMoment(new Date(concierge.lockedUntil), now, site.locale, site.timeZone)}`;
  return concierge.hasPin ? "Tiene PIN" : "Sin PIN: lo crea en su próximo turno";
}

export function conciergeItems(concierges: Concierge[], now: Date, fingerprint = false): ConciergeItem[] {
  return sortConcierges(concierges).map((concierge) => ({
    id: concierge.id,
    name: conciergeName(concierge),
    rutLabel: formatRut(concierge.rut),
    fields: { rut: formatRut(concierge.rut), firstName: concierge.firstName, lastName: concierge.lastName },
    status: concierge.status,
    statusLabel: conciergeStatusLabels[concierge.status],
    pinLabel: pinLabel(concierge, now),
    hasPin: concierge.hasPin,
    // * La huella solo se menciona con la sección encendida o si la tiene (se puede quitar aunque esté apagada).
    passkeyLabel: concierge.hasPasskey
      ? "Con huella"
      : fingerprint
        ? "Sin huella: la registra después de su PIN"
        : undefined,
    hasPasskey: concierge.hasPasskey,
  }));
}
