import { site } from "@/lib/site";
import { formatMoment } from "@/lib/datetime";
import {
  auditAreas,
  auditChanges,
  auditFilters,
  auditSentence,
  auditTarget,
  type AuditArea,
  type AuditContext,
  type AuditFilter,
} from "@/lib/audit";
import { boothText, DEFAULT_BOOTH_TERM, roleLabel, type BoothTerm } from "@/lib/booth-terms";
import type { AuditEntry, Person, Unit } from "@/types/content";
import type { AuditItem } from "@/components/audit/AuditList";
import type { ToggleKey } from "@/types/site";
import { features, toggleLabel } from "../toggles";

/** Convierte la auditoría en lo que muestra la lista. */

export const AUDIT_HREF = "/administracion/auditoria";
export const AUDIT_PER_PAGE = 30;

/** Enlace con los filtros: se omiten los valores por defecto para que la URL quede corta. */
export function auditHref(filter: AuditFilter, area: AuditArea | undefined, page = 1): string {
  const params = new URLSearchParams();
  if (filter !== "changes") params.set("accion", auditFilters[filter].slug);
  if (area) params.set("area", auditAreas[area].slug);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `${AUDIT_HREF}?${query}` : AUDIT_HREF;
}

export function auditContext(
  units: Unit[],
  people: Person[],
  now: Date,
  concierges: Record<string, string> = {},
): AuditContext {
  return {
    concierges: new Map(Object.entries(concierges)),
    units: new Map(units.map((unit) => [unit.id, unit.label])),
    people: new Map(people.map((person) => [person.id, person.name])),
    spots: new Map(site.parking.spots.map((spot) => [spot.id, spot.label])),
    toggles: new Map(
      ([...Object.keys(site.modules), ...Object.keys(features)] as ToggleKey[]).map((key) => [key, toggleLabel(key)]),
    ),
    now,
    locale: site.locale,
    timeZone: site.timeZone,
  };
}

const tones = { INSERT: ["created", "Agregó"], UPDATE: ["updated", "Editó"], DELETE: ["deleted", "Borró"] } as const;

/** Con `term`, los textos dicen guardia en vez de conserje (como los llame el condominio). */
export function auditItems(
  entries: AuditEntry[],
  people: Person[],
  context: AuditContext,
  term: BoothTerm = DEFAULT_BOOTH_TERM,
): AuditItem[] {
  const t = (text: string) => boothText(text, term);
  const byId = new Map(people.map((person) => [person.id, person]));
  // * Una edición sin cambios visibles (ej: el vínculo de la cuenta, registrado antes de ignorarlo en la base) no aporta.
  const shown = entries.filter((entry) => entry.action !== "UPDATE" || auditChanges(entry, context).length > 0);
  return shown.map((entry) => {
    const actor = entry.actorId ? byId.get(entry.actorId) : undefined;
    // * Conserje de turno: la cuenta de conserjería es compartida, así que se nombra a quien estaba de turno.
    const concierge = entry.actorConciergeId && context.concierges?.get(entry.actorConciergeId);
    const [tone, toneLabel] = tones[entry.action];
    return {
      id: entry.id,
      // * Con su perfil: deja claro si fue la administración, conserjería o un vecino.
      actor: concierge
        ? `${concierge} (${roleLabel("concierge", term)})`
        : actor
          ? `${actor.name} (${roleLabel(actor.role, term)})`
          : entry.actorId
            ? "Una persona ya eliminada"
            : "El sistema",
      sentence: t(auditSentence(entry)),
      target: auditTarget(entry, context) || undefined,
      when: formatMoment(new Date(entry.createdAt), context.now, context.locale, context.timeZone),
      tone,
      toneLabel,
      changes: auditChanges(entry, context).map((change) => ({
        field: t(change.field),
        before: change.before && t(change.before),
        after: change.after && t(change.after),
      })),
    };
  });
}
