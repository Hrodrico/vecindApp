import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { demoMode } from "@/lib/demo-mode";
import { getAuditLog, getBoothTerm, getConciergeNames, getPeople, getUnits } from "@/lib/data";
import { auditAreas, auditFilters, parseAuditParams, type AuditArea, type AuditFilter } from "@/lib/audit";
import { boothText } from "@/lib/booth-terms";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { pageCount, parsePage } from "@/lib/pagination";
import { Container } from "@/components/layout/Container";
import { AuditList } from "@/components/audit/AuditList";
import { Pagination } from "@/components/ui/Pagination";
import { PendingContent, PendingLink, PendingNavigation } from "@/components/ui/PendingNavigation";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { ADMIN_HREF } from "@/lib/navigation";
import { AUDIT_PER_PAGE, auditContext, auditHref, auditItems } from "./view";
import { BackLink } from "@/components/ui/BackLink";

export const metadata: Metadata = {
  title: "Auditoría",
};

/** Auditoría: quién creó, cambió o borró qué y cuándo. Solo el super administrador. */
export default function AuditPage({ searchParams }: PageProps<"/administracion/auditoria">) {
  return (
    <Container width="4xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={ADMIN_HREF} to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Auditoría</h1>
        <p className="mt-1 text-muted">Quién agregó, editó o borró qué y cuándo, con el antes y el después.</p>
      </header>
      <Suspense fallback={<AuditSkeleton />}>
        <AuditContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

// * Mismo ancho en las dos filas, así los filtros parten alineados.
const filterLabel = "flex min-h-11 w-16 shrink-0 items-center text-sm font-medium text-muted";

const chip = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition ${
    active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-surface"
  }`;

async function AuditContent({ searchParams }: Pick<PageProps<"/administracion/auditoria">, "searchParams">) {
  const [{ resident }, params, now] = await Promise.all([getSession(), searchParams, getNow()]);
  if (!can(resident.role, "audit:view")) notFound();
  const { filter, area } = parseAuditParams(params);
  const requested = parsePage(params.pagina, Number.MAX_SAFE_INTEGER);
  const [units, people, concierges, term, { entries, total }] = await Promise.all([
    getUnits(),
    getPeople(),
    getConciergeNames(),
    getBoothTerm(),
    getAuditLog({
      actions: auditFilters[filter].actions,
      tables: area ? auditAreas[area].tables : undefined,
      page: requested,
      perPage: AUDIT_PER_PAGE,
    }),
  ]);
  const pages = pageCount(total, AUDIT_PER_PAGE);
  const filters = Object.keys(auditFilters) as AuditFilter[];
  const areas = Object.keys(auditAreas) as AuditArea[];

  return (
    <PendingNavigation>
      <div className="space-y-3">
        {/* * Cada fila con su nombre y, si no cabe, las opciones bajan de línea (deslizar de lado no se descubre). */}
        <nav aria-label="Filtrar por acción" className="flex items-start gap-2">
          <span aria-hidden className={filterLabel}>
            Cambios
          </span>
          <div className="flex flex-wrap gap-2">
            {filters.map((key) => (
              <PendingLink
                key={key}
                href={auditHref(key, area)}
                aria-current={key === filter ? "page" : undefined}
                className={chip(key === filter)}
              >
                {auditFilters[key].label}
              </PendingLink>
            ))}
          </div>
        </nav>
        <nav aria-label="Filtrar por área" className="flex items-start gap-2">
          <span aria-hidden className={filterLabel}>
            Área
          </span>
          <div className="flex flex-wrap gap-2">
            <PendingLink
              href={auditHref(filter, undefined)}
              aria-current={!area ? "page" : undefined}
              className={chip(!area)}
            >
              Todas
            </PendingLink>
            {areas.map((key) => (
              <PendingLink
                key={key}
                href={auditHref(filter, key)}
                aria-current={key === area ? "page" : undefined}
                className={chip(key === area)}
              >
                {boothText(auditAreas[key].label, term)}
              </PendingLink>
            ))}
          </div>
        </nav>
      </div>

      <PendingContent
        fallback={
          <SkeletonPage label="Cargando cambios…">
            <SkeletonList rows={6} />
          </SkeletonPage>
        }
      >
        <AuditList
          items={auditItems(entries, people, auditContext(units, people, now, concierges), term)}
          emptyText={
            demoMode
              ? "En el modo demo no hay auditoría: la registra la base de datos."
              : "No hay cambios con estos filtros. Los cambios antiguos se borran pasado el plazo de la auditoría."
          }
        />
      </PendingContent>

      <Pagination
        page={Math.min(requested, pages)}
        pageCount={pages}
        hrefFor={(page) => auditHref(filter, area, page)}
      />
    </PendingNavigation>
  );
}

function AuditSkeleton() {
  return (
    <SkeletonPage>
      <div className="flex gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-28 rounded-full" />
        ))}
      </div>
      <SkeletonList rows={6} />
    </SkeletonPage>
  );
}
