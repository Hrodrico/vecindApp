import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getMaintenanceRequests, getUnits } from "@/lib/data";
import { maintenanceFilters, parseMaintenanceParams, scopeFilters, type MaintenanceFilter } from "@/lib/maintenance";
import { ADMIN_HREF } from "@/lib/navigation";
import { pageCount, parsePage } from "@/lib/pagination";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { MaintenanceList } from "@/components/maintenance/MaintenanceList";
import { Pagination } from "@/components/ui/Pagination";
import { PendingContent, PendingLink, PendingNavigation } from "@/components/ui/PendingNavigation";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import type { MaintenanceScope } from "@/types/content";
import { REQUESTS_HREF } from "../view";
import {
  MAINTENANCE_REPORT_HREF,
  MAINTENANCE_TITLE,
  maintenanceListHref,
  maintenanceListItems,
  maintenanceViewer,
} from "./view";
import { BackLink } from "@/components/ui/BackLink";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: MAINTENANCE_TITLE,
};

/** Mantención: solicitudes de espacios comunes y de la propia vivienda, con su estado. */
export default function MaintenancePage({ searchParams }: PageProps<"/solicitudes/mantencion">) {
  if (!site.modules.maintenance) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BackLink href={REQUESTS_HREF} to={site.labels.maintenance} />
          <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{MAINTENANCE_TITLE}</h1>
          <p className="mt-1 text-muted">Reporta un problema y sigue su avance.</p>
        </div>
        <Link
          href={MAINTENANCE_REPORT_HREF}
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none"
        >
          Reportar un problema
        </Link>
      </header>
      <Suspense fallback={<MaintenanceSkeleton />}>
        <MaintenanceContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

// * Mismo ancho en las dos filas, así los filtros parten alineados; si no caben, bajan a otra línea bajo los suyos (deslizar de lado no se descubre).
const filterLabel = "flex min-h-11 w-14 shrink-0 items-center text-sm font-medium text-muted";

const chip = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition ${
    active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-surface"
  }`;

async function MaintenanceContent({ searchParams }: Pick<PageProps<"/solicitudes/mantencion">, "searchParams">) {
  const [session, modules, params, now] = await Promise.all([
    getSession(),
    getVisibleModules(),
    searchParams,
    getNow(),
  ]);
  if (!modules.maintenance) {
    return (
      <Alert severity="info" role="status">
        {MAINTENANCE_TITLE} está desactivada por la administración.
        {can(session.resident.role, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderla en Administración
            </Link>
          </>
        )}
      </Alert>
    );
  }
  const { filter, scope } = parseMaintenanceParams(params);
  const perPage = site.maintenance.requestsPerPage;
  const requested = parsePage(params.pagina, Number.MAX_SAFE_INTEGER);
  const [units, { requests, total }] = await Promise.all([
    getUnits(),
    getMaintenanceRequests({
      viewer: maintenanceViewer(session),
      statuses: maintenanceFilters[filter].statuses,
      scope,
      page: requested,
      perPage,
    }),
  ]);
  const pages = pageCount(total, perPage);
  const filters = Object.keys(maintenanceFilters) as MaintenanceFilter[];
  const scopes = Object.keys(scopeFilters) as MaintenanceScope[];

  return (
    <PendingNavigation>
      <div className="space-y-3">
        {/* * Cada fila con su nombre: sin él, las dos tenían un "Todas" marcado y no se sabía qué filtraba cada una. */}
        <nav aria-label="Filtrar por estado" className="flex items-start gap-2">
          <span aria-hidden className={filterLabel}>
            Estado
          </span>
          <div className="flex flex-wrap gap-2">
            {filters.map((key) => (
              <PendingLink
                key={key}
                href={maintenanceListHref(key, scope)}
                aria-current={key === filter ? "page" : undefined}
                className={chip(key === filter)}
              >
                {maintenanceFilters[key].label}
              </PendingLink>
            ))}
          </div>
        </nav>
        <nav aria-label="Filtrar por lugar" className="flex items-start gap-2">
          <span aria-hidden className={filterLabel}>
            Dónde
          </span>
          <div className="flex flex-wrap gap-2">
            <PendingLink
              href={maintenanceListHref(filter)}
              aria-current={!scope ? "page" : undefined}
              className={chip(!scope)}
            >
              Cualquiera
            </PendingLink>
            {scopes.map((key) => (
              <PendingLink
                key={key}
                href={maintenanceListHref(filter, key)}
                aria-current={key === scope ? "page" : undefined}
                className={chip(key === scope)}
              >
                {scopeFilters[key].label}
              </PendingLink>
            ))}
          </div>
        </nav>
      </div>

      <PendingContent
        fallback={
          <SkeletonPage label="Cargando solicitudes…">
            <SkeletonList rows={4} />
          </SkeletonPage>
        }
      >
        <MaintenanceList
          items={maintenanceListItems(requests, units, now)}
          emptyText={filter === "pending" ? "No hay solicitudes pendientes." : "No hay solicitudes con estos filtros."}
          emptyHint={
            filter === "pending"
              ? "Si ves algo que arreglar en el condominio o en tu vivienda, repórtalo."
              : "Prueba con otro estado o tipo."
          }
        />
      </PendingContent>

      <Pagination
        page={Math.min(requested, pages)}
        pageCount={pages}
        hrefFor={(page) => maintenanceListHref(filter, scope, page)}
      />
    </PendingNavigation>
  );
}

function MaintenanceSkeleton() {
  return (
    <SkeletonPage>
      <div className="flex gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-28 rounded-full" />
        ))}
      </div>
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
