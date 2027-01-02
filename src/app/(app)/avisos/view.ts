import { site } from "@/lib/site";
import {
  announcementKindLabels,
  isAnnouncementKind,
  isCurrent,
  readCountLabel,
  resolvedLabel,
  whenLabel,
  type AnnouncementViewer,
} from "@/lib/announcements";
import { boothText, DEFAULT_BOOTH_TERM, roleLabel, type BoothTerm } from "@/lib/booth-terms";
import { conciergeName } from "@/lib/concierges";
import { formatMoment, localDate } from "@/lib/datetime";
import { announcementHref, moduleHrefs } from "@/lib/navigation";
import { introductionText, replacementVisibleDays, type ReplacementPeriod } from "@/lib/replacement";
import { stripRichText } from "@/lib/rich-text";
import { can } from "@/lib/roles";
import type { Session } from "@/lib/session";
import { excerpt } from "@/lib/wall";
import type {
  Announcement,
  AnnouncementKind,
  AnnouncementReadCount,
  AnnouncementTemplateInput,
  Concierge,
  ImageAsset,
  Unit,
} from "@/types/content";
import type { AttachedFile } from "@/components/announcements/useAttachedFile";
import type { AnnouncementPhrase } from "@/components/announcements/AnnouncementComposer";
import type { AnnouncementItem } from "@/components/announcements/AnnouncementCard";
import { conciergeCardHref, conciergePhotoSrc, replacementCardHref } from "../conserjes/view";

/** Convierte los avisos en lo que muestran los componentes. */

export const ANNOUNCEMENTS_HREF = moduleHrefs.announcements;
export const announcementEditHref = (id: string) => `${announcementHref(id)}/editar`;
export const announcementDocumentHref = (id: string) => `${ANNOUNCEMENTS_HREF}/documento/${id}`;
const photoSrc = (id: string) => `${ANNOUNCEMENTS_HREF}/fotos/${id}`;

export const announcementViewer = ({ resident, units }: Session, now: Date): AnnouncementViewer => ({
  personId: resident.id,
  unitIds: units.map((unit) => unit.id),
  publisher: can(resident, "announcements:publish"),
  today: localDate(now, site.timeZone),
});

// * ---------- Filtros del listado ----------

export type AnnouncementFilter = "current" | "past";
export const announcementFilters: Record<AnnouncementFilter, string> = { current: "Vigentes", past: "Anteriores" };

export function parseAnnouncementParams(params: Record<string, string | string[] | undefined>): {
  filter: AnnouncementFilter;
  kind?: AnnouncementKind;
} {
  const kind = typeof params.tipo === "string" ? params.tipo : "";
  return {
    filter: params.estado === "anteriores" ? "past" : "current",
    ...(isAnnouncementKind(kind) && { kind }),
  };
}

export function announcementListHref(filter: AnnouncementFilter, kind?: AnnouncementKind, page = 1): string {
  const query = new URLSearchParams();
  if (filter === "past") query.set("estado", "anteriores");
  if (kind) query.set("tipo", kind);
  if (page > 1) query.set("pagina", String(page));
  const search = query.toString();
  return search ? `${ANNOUNCEMENTS_HREF}?${search}` : ANNOUNCEMENTS_HREF;
}

// * ---------- Textos ----------

/** "Casa 3, Casa 4 y Casa 9"; con muchas, "Casa 3, Casa 4 y 5 más". */
export function unitListLabel(unitIds: string[], units: Unit[], max = 3): string {
  const labels = units.filter((unit) => unitIds.includes(unit.id)).map((unit) => unit.label);
  if (labels.length <= 1) return labels[0] ?? "";
  if (labels.length <= max) return `${labels.slice(0, -1).join(", ")} y ${labels.at(-1)}`;
  return `${labels.slice(0, max - 1).join(", ")} y ${labels.length - max + 1} más`;
}

/** A quién le llegó. El vecino sabe que no es para todos, pero no qué otras viviendas lo recibieron. */
export function audienceLabel(unitIds: string[], viewer: AnnouncementViewer, units: Unit[], max?: number): string {
  return (viewer.publisher && unitListLabel(unitIds, units, max)) || "algunas viviendas";
}

/**
 * Quién lo publicó: al vecino, solo el perfil ("Conserjería"): el aviso es oficial, no de una persona. Quien publica
 * ve además el conserje de turno.
 */
export function publisherLabel(
  item: Pick<Announcement, "authorRole" | "conciergeId">,
  term: BoothTerm,
  conciergeNames?: Record<string, string>,
): string {
  const role = roleLabel(item.authorRole, term);
  const name = item.conciergeId && conciergeNames?.[item.conciergeId];
  return name ? `${role} (${name})` : role;
}

type Context = {
  viewer: AnnouncementViewer;
  now: Date;
  term?: BoothTerm;
  units?: Unit[];
  conciergeNames?: Record<string, string>;
  /** Solo para quien publica. */
  counts?: Record<string, AnnouncementReadCount>;
};

export function announcementItem(
  item: Announcement,
  { viewer, now, term = DEFAULT_BOOTH_TERM, units = [], conciergeNames, counts }: Context,
): AnnouncementItem {
  const [first] = item.photos;
  const current = isCurrent(item, viewer.today);
  const count = counts?.[item.id];
  const body = excerpt(stripRichText(item.body), 140).text;
  return {
    id: item.id,
    href: announcementHref(item.id),
    kind: item.kind,
    kindLabel: announcementKindLabels[item.kind],
    title: item.title,
    excerpt: body || undefined,
    whenLabel: whenLabel(item, viewer.today, site.locale) ?? undefined,
    metaLabel: `${publisherLabel(item, term, conciergeNames)} · ${formatMoment(new Date(item.publishedAt), now, site.locale, site.timeZone)}`,
    cover: first && {
      src: `${photoSrc(first.id)}/miniatura`,
      // * El título ya dice qué es: la miniatura no agrega nada al lector de pantalla.
      alt: "",
      unoptimized: true,
    },
    // * Quien lo publicó ya sabe lo que dice.
    isNew: current && !item.read && item.authorId !== viewer.personId,
    closedLabel: item.resolvedAt ? resolvedLabel(item.kind) : undefined,
    audienceLabel: item.unitIds.length ? `Solo para ${audienceLabel(item.unitIds, viewer, units)}` : undefined,
    readLabel: count ? readCountLabel(count) : undefined,
  };
}

export const announcementImages = (item: Announcement): ImageAsset[] =>
  item.photos.map((photo, index) => ({
    src: photoSrc(photo.id),
    thumbSrc: `${photoSrc(photo.id)}/miniatura`,
    alt: `Foto ${index + 1} de ${item.photos.length}: ${item.title}`,
    // * Privadas (se leen con la sesión) y ya comprimidas en el celular.
    unoptimized: true,
  }));

/** Lo que la caseta avisa todos los días: un toque llena el título y el detalle. */
export const announcementPhrases: Record<AnnouncementKind, AnnouncementPhrase[]> = {
  works: [
    {
      label: "Medición de la luz",
      title: "Vienen a medir la luz",
      body: "El técnico pasa casa por casa. Deja libre el acceso al medidor.",
    },
    {
      label: "Medición del agua",
      title: "Vienen a medir el agua",
      body: "El técnico pasa casa por casa. Deja libre el acceso al medidor.",
    },
    {
      label: "Técnico de internet",
      title: "Un técnico trabaja en la red de internet",
      body: "El servicio puede tener cortes breves mientras trabaja.",
    },
    {
      label: "Trabajos en cámaras",
      title: "Personal trabaja en las cámaras subterráneas",
      body: "Verás las tapas abiertas y señalizadas. Circula con cuidado, sobre todo con niños y mascotas.",
    },
  ],
  service: [
    {
      label: "Corte de luz",
      title: "Corte de luz en el sector",
      body: "La compañía ya está avisada. Avisaremos por aquí cuando vuelva.",
    },
    {
      label: "Corte de agua",
      title: "Corte de agua",
      body: "Junta agua para lo que necesites mientras dura el corte.",
    },
    {
      label: "Calle cortada",
      title: "Calle cortada al tránsito",
      body: "Si vas a salir o esperas a alguien, considera otra ruta.",
    },
    {
      label: "Portón con problemas",
      title: "El portón tiene problemas",
      body: "Mientras se arregla, la conserjería lo abre a mano. Ten paciencia al entrar y salir.",
    },
  ],
  lost_found: [
    { label: "Llaves", title: "Encontramos unas llaves", body: "Están en la caseta. Si son tuyas, pasa a buscarlas." },
    {
      label: "Bolso o banano",
      title: "Encontramos un bolso",
      body: "Está en la caseta. Para retirarlo, dinos qué trae adentro.",
    },
    {
      label: "Pase o tarjeta",
      title: "Encontramos un pase escolar",
      body: "Está en la caseta. Si es de alguien de tu casa, pasa a buscarlo.",
    },
    {
      label: "Mascota de afuera",
      title: "Hay una mascota perdida en el condominio",
      body: "No es de una vivienda de aquí. Si la reconoces, avisa en la caseta.",
    },
  ],
  notice: [
    {
      label: "Asamblea",
      title: "Asamblea de copropietarios",
      body: "Te esperamos. Si no puedes ir, deja un poder a otro copropietario.",
    },
    {
      label: "Reemplazo en la conserjería",
      title: "Reemplazo en la conserjería",
      body: "Una persona de reemplazo atiende la caseta. En la ficha adjunta puedes ver su nombre y su foto.",
    },
  ],
};

/**
 * El aviso que presenta a un conserje (en Conserjes, "Avisar a la comunidad"): el texto ya escrito, su foto y su ficha
 * para vecinos, sin el RUN. Quien publica lo revisa y lo publica. El de un reemplazo se ve hasta que termina.
 */
export function conciergeIntroduction({
  concierge,
  period,
  ...context
}: {
  concierge: Pick<Concierge, "id" | "firstName" | "lastName" | "kind" | "photo">;
  period: ReplacementPeriod | null;
  term: BoothTerm;
  signature: string[];
  today: string;
  shiftTimes: string[];
}): { template: AnnouncementTemplateInput; attachment: AttachedFile; photo?: AttachedFile } {
  const { id, kind, photo } = concierge;
  const { term, signature, today, shiftTimes } = context;
  const name = conciergeName(concierge);
  const dates = kind === "replacement" ? period : null;
  const photoSrc = conciergePhotoSrc(id, photo);
  return {
    template: {
      kind: "notice",
      ...introductionText({
        concierge,
        period: dates,
        signature,
        t: (text) => boothText(text, term),
        today,
        shiftTimes,
        locale: site.locale,
        timeZone: site.timeZone,
      }),
      visibleDays: dates ? replacementVisibleDays(dates, today, shiftTimes) : 7,
      push: false,
    },
    attachment: { href: dates ? replacementCardHref(id, dates) : conciergeCardHref(id), name: `Ficha ${name}.pdf` },
    photo: photoSrc ? { href: photoSrc, name: `Foto ${name}` } : undefined,
  };
}
