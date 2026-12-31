import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  announcementKindLabels,
  canEditAnnouncement,
  documentSize,
  isCurrent,
  JUST_PUBLISHED,
  readCountLabel,
  resolvedLabel,
  resolveLabel,
  whenLabel,
} from "@/lib/announcements";
import {
  getAnnouncement,
  getAnnouncementReadCounts,
  getAnnouncementReaders,
  getBoothTerm,
  getConciergeNames,
  getEnabledFeatures,
  getUnits,
} from "@/lib/data";
import { dayLabel, formatMoment } from "@/lib/datetime";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { KindIcon } from "@/components/announcements/KindIcon";
import { MarkAnnouncementRead } from "@/components/announcements/MarkAnnouncementRead";
import { Container } from "@/components/layout/Container";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import { ActionForm } from "@/components/ui/ActionForm";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { EyeIcon, FileTextIcon, MegaphoneIcon } from "@/components/ui/icons";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { RichText } from "@/components/ui/RichText";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import { deleteAnnouncementAction, markAnnouncementReadAction, resolveAnnouncementAction } from "../actions";
import {
  announcementDocumentHref,
  announcementEditHref,
  announcementImages,
  ANNOUNCEMENTS_HREF,
  announcementViewer,
  audienceLabel,
  publisherLabel,
} from "../view";

// * Sin el título del aviso: el metadato se genera sin sesión y el aviso es privado.
export const metadata: Metadata = {
  title: site.labels.announcements,
};

/** ! Un id de marcador para prerenderizar el esqueleto con Cache Components (ver /muro/[id]). */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Un aviso completo: fotos, detalle, documento y, para quien publica, cuántos lo leyeron. */
export default function AnnouncementPage({ params, searchParams }: PageProps<"/avisos/[id]">) {
  if (!site.modules.announcements) notFound();
  return (
    <Container width="3xl" className="space-y-4 py-6 lg:py-10">
      <BackLink href={ANNOUNCEMENTS_HREF} to={site.labels.announcements} />
      <Suspense fallback={<AnnouncementSkeleton />}>
        <AnnouncementContent params={params} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function AnnouncementContent({ params, searchParams }: PageProps<"/avisos/[id]">) {
  const [{ id }, query, session, now, modules] = await Promise.all([
    params,
    searchParams,
    getSession(),
    getNow(),
    getVisibleModules(),
  ]);
  if (!modules.announcements) notFound();
  const viewer = announcementViewer(session, now);
  const item = await getAnnouncement(id, viewer);
  // * Se llega desde una notificación antigua: lo perdido ya apareció o el aviso se borró. Un "no encontrado" confunde.
  if (!item)
    return (
      <EmptyState
        icon={<MegaphoneIcon />}
        title="Este aviso ya no está disponible"
        description="Puede que ya haya terminado o que lo hayan borrado."
      />
    );

  const justPublished = query[JUST_PUBLISHED] !== undefined && item.authorId === session.resident.id;
  const readers = can(session.resident, "announcements:readers");
  const [term, features, units, counts, readBy] = await Promise.all([
    getBoothTerm(),
    getEnabledFeatures(),
    getUnits(),
    viewer.publisher ? getAnnouncementReadCounts([id]) : undefined,
    readers ? getAnnouncementReaders(id) : [],
  ]);
  const conciergeNames = viewer.publisher && features.conciergeShift ? await getConciergeNames() : undefined;
  const current = isCurrent(item, viewer.today);
  const expired = !item.resolvedAt && !current;
  const when = whenLabel(item, viewer.today, site.locale);
  const count = counts?.[item.id];
  const moment = (iso: string) => formatMoment(new Date(iso), now, site.locale, site.timeZone);

  const actions: MenuAction[] = canEditAnnouncement(session.resident, item)
    ? [
        { id: "editar", label: "Editar", href: announcementEditHref(item.id) },
        {
          id: "borrar",
          label: "Borrar aviso",
          destructive: true,
          panel: (
            <ConfirmForm
              action={deleteAnnouncementAction}
              fields={{ id: item.id }}
              title="¿Borrar el aviso?"
              text={`Se borra para todos, con sus fotos y su notificación. Si solo terminó, usa "${resolveLabel(item.kind)}".`}
              button="Sí, borrar"
            />
          ),
        },
      ]
    : [];

  const details = [
    { label: "Publicado por", value: publisherLabel(item, term, conciergeNames) },
    { label: "Fecha", value: `${moment(item.publishedAt)}${item.editedAt ? " (editado)" : ""}` },
    ...(item.unitIds.length
      ? [{ label: "Solo para", value: audienceLabel(item.unitIds, viewer, units, Infinity) }]
      : []),
    ...(viewer.publisher && current
      ? [{ label: "Se muestra hasta", value: dayLabel(item.visibleUntil, viewer.today, site.locale) }]
      : []),
  ];

  return (
    <article aria-labelledby="aviso" className="relative space-y-5">
      {!item.read && !justPublished && <MarkAnnouncementRead id={item.id} action={markAnnouncementReadAction} />}
      <header className="space-y-1 pr-12">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-muted">
          <KindIcon kind={item.kind} className="h-4 w-4 text-primary" />
          {announcementKindLabels[item.kind]}
          {!current && (
            <span className="rounded-full border border-border px-2 py-0.5 text-xs text-foreground">
              {item.resolvedAt ? resolvedLabel(item.kind) : "Ya no está vigente"}
            </span>
          )}
        </p>
        <h1 id="aviso" className="text-2xl font-bold tracking-tight break-words lg:text-3xl">
          {item.title}
        </h1>
        {when && <p className="text-lg font-semibold text-accent-text">{when}</p>}
      </header>
      <ActionMenu label={`Opciones del aviso "${item.title}"`} actions={actions} className="absolute top-0 right-0" />

      {item.body && <RichText text={item.body} className="max-w-prose whitespace-pre-line" />}

      {item.photos.length > 0 && <ImageGallery images={announcementImages(item)} label={`Fotos de ${item.title}`} />}

      {item.document && (
        // ! Se descarga y no se abre en otra pestaña: en la app instalada en el iPhone, un PDF abierto no deja volver.
        <a
          href={announcementDocumentHref(item.id)}
          download={item.document.name}
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-border px-4 py-2 text-sm transition duration-200 hover:border-accent hover:bg-accent/15"
        >
          <FileTextIcon aria-hidden className="h-6 w-6 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold break-words">{item.document.name}</span>
            <span className="block text-muted">Descargar PDF · {documentSize(item.document.bytes)}</span>
          </span>
        </a>
      )}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl border border-border p-4">
        {details.map((detail) => (
          <div key={detail.label} className="min-w-0 break-words">
            <dt className="text-sm font-semibold">{detail.label}</dt>
            <dd>{detail.value}</dd>
          </div>
        ))}
      </dl>

      {viewer.publisher && !expired && (
        <ActionForm action={resolveAnnouncementAction}>
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="resolved" value={String(!item.resolvedAt)} />
          <button type="submit" className={`${buttonClass("secondary")} w-full sm:w-auto`}>
            {item.resolvedAt ? "Volver a mostrar" : resolveLabel(item.kind)}
          </button>
        </ActionForm>
      )}

      {count && (
        <section aria-labelledby="lectura" className="space-y-3 rounded-2xl bg-surface p-4">
          <h2 id="lectura" className="flex items-center gap-2 font-semibold">
            <EyeIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
            {readCountLabel(count)}
          </h2>
          {readBy.length > 0 && (
            <details className="group/readers">
              <summary className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-semibold text-primary underline">
                Ver quiénes lo leyeron ({readBy.length})
              </summary>
              <ul aria-label="Quiénes lo leyeron" className="divide-y divide-border text-sm">
                {readBy.map((reader) => (
                  <li
                    key={`${reader.name}-${reader.readAt}`}
                    className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2"
                  >
                    <span>
                      <span className="font-semibold">{reader.name}</span>
                      {reader.unitLabel && <span className="text-muted"> · {reader.unitLabel}</span>}
                    </span>
                    <span className="text-muted">{moment(reader.readAt)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </article>
  );
}

function AnnouncementSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-4 w-40 rounded" />
      <Skeleton className="h-9 w-3/4 rounded-lg" />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-28 w-full rounded-2xl" />
    </SkeletonPage>
  );
}
