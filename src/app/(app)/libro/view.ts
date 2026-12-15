import { site } from "@/lib/site";
import { roleLabel, type BoothTerm } from "@/lib/booth-terms";
import { localTime } from "@/lib/datetime";
import { logbookKindLabels, logbookStatusLabels, type LogbookFilter, logbookFilters } from "@/lib/logbook";
import { logbookHref, moduleHrefs } from "@/lib/navigation";
import { excerpt } from "@/lib/wall";
import type { ImageAsset, LogbookEntry, Unit } from "@/types/content";
import type { LogbookItem } from "@/components/logbook/LogbookEntryCard";

/** Convierte los registros del libro en lo que muestran los componentes. */

export const LOGBOOK_HREF = moduleHrefs.logbook;
const photoSrc = (id: string) => `${LOGBOOK_HREF}/fotos/${id}`;

/** El libro de un día y con un filtro: `/libro?dia=2026-12-14&tipo=reclamos`. Hoy y "Todo" no van en la URL. */
export function logbookListHref(day: string, today: string, filter: LogbookFilter = "all"): string {
  const query = new URLSearchParams();
  if (day !== today) query.set("dia", day);
  const slug = logbookFilters.find((option) => option.value === filter)?.slug;
  if (slug) query.set("tipo", slug);
  const search = query.toString();
  return search ? `${LOGBOOK_HREF}?${search}` : LOGBOOK_HREF;
}

/** Quién lo anotó: el conserje de turno o, sin él, el perfil ("Conserjería"). */
export function logbookAuthorLabel(
  entry: Pick<LogbookEntry, "authorRole" | "conciergeId">,
  term: BoothTerm,
  conciergeNames?: Record<string, string>,
): string {
  return (entry.conciergeId && conciergeNames?.[entry.conciergeId]) || roleLabel(entry.authorRole, term);
}

export const unitLabel = (unitId: string | null, units: Unit[]) =>
  (unitId && units.find((unit) => unit.id === unitId)?.label) || null;

export function logbookPhotos(entry: LogbookEntry): ImageAsset[] {
  return entry.photos.map((photo, i) => ({
    src: photoSrc(photo.id),
    thumbSrc: `${photoSrc(photo.id)}/miniatura`,
    alt: `Foto ${i + 1} de "${entry.activity}"`,
    unoptimized: true,
  }));
}

type Context = { term: BoothTerm; units: Unit[]; conciergeNames?: Record<string, string>; withDay?: boolean };

export function logbookItem(entry: LogbookEntry, { term, units, conciergeNames, withDay }: Context): LogbookItem {
  const at = new Date(entry.occurredAt);
  const time = localTime(at, site.timeZone);
  const day = at.toLocaleDateString(site.locale, { timeZone: site.timeZone, day: "numeric", month: "short" });
  return {
    id: entry.id,
    href: logbookHref(entry.id),
    kind: entry.kind,
    kindLabel: logbookKindLabels[entry.kind],
    timeLabel: time,
    ...(withDay && { dayLabel: day }),
    activity: entry.activity,
    notes: entry.notes ? excerpt(entry.notes, 160).text : undefined,
    unitLabel: unitLabel(entry.unitId, units) ?? undefined,
    authorLabel: logbookAuthorLabel(entry, term, conciergeNames),
    statusLabel: entry.status ? logbookStatusLabels[entry.status] : undefined,
    open: entry.status === "open",
    answered: Boolean(entry.response),
    edited: Boolean(entry.editedAt),
    photoCount: entry.photos.length,
  };
}
