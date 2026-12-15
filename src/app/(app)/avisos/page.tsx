import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { announcementKindLabels, announcementKinds, ANNOUNCEMENTS_PER_PAGE, isCurrent } from "@/lib/announcements";
import {
  getAnnouncementReadCounts,
  getAnnouncements,
  getAnnouncementTemplates,
  getBoothTerm,
  getConciergeNames,
  getEnabledFeatures,
  getUnits,
} from "@/lib/data";
import {
  ADMIN_HREF,
  ANNOUNCEMENT_TEMPLATES_HREF,
  NEW_ANNOUNCEMENT_HREF,
  templateAnnouncementHref,
} from "@/lib/navigation";
import { pageCount, parsePage } from "@/lib/pagination";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { AnnouncementCard } from "@/components/announcements/AnnouncementCard";
import { KindIcon } from "@/components/announcements/KindIcon";
import { Container } from "@/components/layout/Container";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { filterChipClass, filterLabelClass } from "@/components/ui/filter-styles";
import { MegaphoneIcon, PencilIcon, PlusIcon } from "@/components/ui/icons";
import { Pagination } from "@/components/ui/Pagination";
import { PendingContent, PendingLink, PendingNavigation, PendingSelect } from "@/components/ui/PendingNavigation";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { BoothText } from "../booth-text";
import {
  announcementFilters,
  announcementItem,
  announcementListHref,
  announcementViewer,
  parseAnnouncementParams,
  type AnnouncementFilter,
} from "./view";

export const metadata: Metadata = {
  title: site.labels.announcements,
};

/** Avisos de la conserjería y la administración: los vigentes y los anteriores. */
export default function AnnouncementsPage({ searchParams }: PageProps<"/avisos">) {
  if (!site.modules.announcements) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.announcements}</h1>
        <p className="mt-1 text-muted">
          <BoothText>Lo que informan la conserjería y la administración.</BoothText>
        </p>
      </header>
      <Suspense fallback={<AnnouncementsSkeleton />}>
        <AnnouncementsContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

// * Mismo ancho en las dos filas, así los filtros parten alineados.
const rowLabel = `${filterLabelClass} w-14`;

async function AnnouncementsContent({ searchParams }: Pick<PageProps<"/avisos">, "searchParams">) {
  const [session, now, modules, params] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    searchParams,
  ]);
  const { resident } = session;
  if (!modules.announcements) {
    return (
      <Alert severity="info" role="status">
        Avisos está desactivado por la administración.
        {can(resident, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlo en Administración
            </Link>
          </>
        )}
      </Alert>
    );
  }

  const viewer = announcementViewer(session, now);
  const { filter, kind } = parseAnnouncementParams(params);
  const [all, term, features, units, templates] = await Promise.all([
    getAnnouncements(viewer),
    getBoothTerm(),
    getEnabledFeatures(),
    getUnits(),
    viewer.publisher ? getAnnouncementTemplates() : [],
  ]);
  const editsTemplates = can(resident, "announcements:templates");
  const matching = all.filter(
    (item) => isCurrent(item, viewer.today) === (filter === "current") && (!kind || item.kind === kind),
  );
  const pages = pageCount(matching.length, ANNOUNCEMENTS_PER_PAGE);
  const page = parsePage(params.pagina, pages);
  const shown = matching.slice((page - 1) * ANNOUNCEMENTS_PER_PAGE, page * ANNOUNCEMENTS_PER_PAGE);
  const [counts, conciergeNames] = viewer.publisher
    ? await Promise.all([
        getAnnouncementReadCounts(shown.map((item) => item.id)),
        features.conciergeShift ? getConciergeNames() : undefined,
      ])
    : [];

  return (
    <>
      {viewer.publisher && (
        <Link href={NEW_ANNOUNCEMENT_HREF} className={`${buttonClass("primary")} w-full sm:w-auto`}>
          <PlusIcon aria-hidden className="h-5 w-5" />
          Publicar un aviso
        </Link>
      )}

      {viewer.publisher && (templates.length > 0 || editsTemplates) && (
        <section aria-labelledby="quick-announcements" className="space-y-2">
          <h2 id="quick-announcements" className="text-sm font-semibold">
            Avisos rápidos
          </h2>
          {templates.length === 0 && (
            <p className="text-sm text-muted">
              Deja escrito lo que avisas seguido (ej: la sala de basura cerrada) y publícalo con un toque.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {templates.map((template) => (
              <Link
                key={template.id}
                href={templateAnnouncementHref(template.id)}
                className={buttonClass("secondary", "sm")}
              >
                <KindIcon kind={template.kind} className="h-4 w-4 shrink-0 text-primary" />
                {template.title}
              </Link>
            ))}
            {editsTemplates && (
              <Link href={ANNOUNCEMENT_TEMPLATES_HREF} className={buttonClass("secondary", "sm")}>
                {templates.length ? (
                  <PencilIcon aria-hidden className="h-4 w-4 shrink-0 text-primary" />
                ) : (
                  <PlusIcon aria-hidden className="h-4 w-4 shrink-0 text-primary" />
                )}
                {templates.length ? "Editar avisos rápidos" : "Crear avisos rápidos"}
              </Link>
            )}
          </div>
        </section>
      )}

      <PendingNavigation>
        <div className="space-y-3">
          <nav aria-label="Filtrar por estado" className="flex items-start gap-2">
            <span aria-hidden className={rowLabel}>
              Estado
            </span>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(announcementFilters) as AnnouncementFilter[]).map((key) => (
                <PendingLink
                  key={key}
                  href={announcementListHref(key, kind)}
                  aria-current={key === filter ? "page" : undefined}
                  className={filterChipClass(key === filter)}
                >
                  {announcementFilters[key]}
                </PendingLink>
              ))}
            </div>
          </nav>
          <PendingSelect
            id="announcement-kind"
            label="Tipo"
            name="tipo"
            value={kind ?? ""}
            labelClassName={rowLabel}
            hidden={filter === "past" ? { estado: "anteriores" } : {}}
            options={[
              { value: "", label: "Todos", href: announcementListHref(filter) },
              ...announcementKinds.map((option) => ({
                value: option,
                label: announcementKindLabels[option],
                href: announcementListHref(filter, option),
              })),
            ]}
          />
        </div>

        <PendingContent
          fallback={
            <SkeletonPage label="Cargando avisos…">
              <SkeletonList rows={4} />
            </SkeletonPage>
          }
        >
          {shown.length === 0 ? (
            <EmptyState
              icon={<MegaphoneIcon />}
              title={filter === "current" ? "No hay avisos vigentes" : "No hay avisos anteriores"}
              description={
                kind
                  ? "Prueba con otro tipo."
                  : filter === "current"
                    ? "Aquí verás trabajos, cortes, cosas perdidas y comunicados."
                    : "Los avisos pasan aquí cuando terminan."
              }
            />
          ) : (
            <ul aria-label="Avisos" className="space-y-3">
              {shown.map((item) => (
                <li key={item.id}>
                  <AnnouncementCard
                    item={announcementItem(item, { viewer, now, term, units, conciergeNames, counts })}
                  />
                </li>
              ))}
            </ul>
          )}
        </PendingContent>

        <Pagination page={page} pageCount={pages} hrefFor={(n) => announcementListHref(filter, kind, n)} />
      </PendingNavigation>
    </>
  );
}

function AnnouncementsSkeleton() {
  return (
    <SkeletonPage>
      <div className="flex gap-2">
        {Array.from({ length: 2 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-28 rounded-full" />
        ))}
      </div>
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
