import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getConciergeNames, getEnabledFeatures, getUnits, getVisitorEntries } from "@/lib/data";
import { historyHref, parseHistorySearch } from "@/lib/history";
import { PAGE_SIZE, pageCount, pageSlice, parsePage } from "@/lib/pagination";
import { moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { matchesVisitorQuery } from "@/lib/visitors";
import { Container } from "@/components/layout/Container";
import { VisitorEntryList } from "@/components/visitors/VisitorEntryList";
import { visitorEntryItems } from "../view";
import { SkeletonList } from "@/components/ui/Skeleton";
import { ClearableInput } from "@/components/ui/ClearableInput";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { DateField } from "@/components/ui/DateField";
import { HistoryResultsHeading, HistorySkeleton } from "@/components/ui/HistoryResults";
import { Pagination } from "@/components/ui/Pagination";
import { PendingContent, PendingNavigation } from "@/components/ui/PendingNavigation";

export const metadata: Metadata = {
  title: "Historial de visitas",
};

/** Días que muestra el historial si no se eligen fechas. */
const DEFAULT_DAYS = 7;
/** Tope de ingresos por consulta: con más, se pide acotar las fechas o la búsqueda. */
const MAX_RESULTS = 500;

/** Historial de visitas con búsqueda, para conserjería y administración. */
export default function VisitorHistoryPage({ searchParams }: PageProps<"/visitas/historial">) {
  if (!site.modules.visitors) notFound();

  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={moduleHrefs.visitors} to={site.labels.visitors} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Historial de visitas</h1>
        <p className="mt-1 text-muted">
          Busca por patente, nombre, apellido, RUT o vivienda, en las fechas que elijas.
        </p>
      </header>
      <Suspense fallback={<HistorySkeleton />}>
        <HistoryContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function HistoryContent({ searchParams }: Pick<PageProps<"/visitas/historial">, "searchParams">) {
  const [{ resident }, now, modules, features, params] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    getEnabledFeatures(),
    searchParams,
  ]);
  if (!modules.visitors || !can(resident, "visitors:manage")) notFound();

  const search = parseHistorySearch(params, { now, timeZone: site.timeZone, defaultDays: DEFAULT_DAYS });
  const { from, to, today, query, range } = search;
  const [entries, units, conciergeNames] = await Promise.all([
    range ? getVisitorEntries({ ...range, limit: MAX_RESULTS }) : [],
    getUnits(),
    features.conciergeShift ? getConciergeNames() : undefined,
  ]);
  const unitLabel = (id: string) => units.find((unit) => unit.id === id)?.label ?? id;
  const found = query ? entries.filter((entry) => matchesVisitorQuery(entry, unitLabel(entry.unitId), query)) : entries;
  const pages = pageCount(found.length, PAGE_SIZE.list);
  const page = parsePage(params.pagina, pages);
  const hrefFor = (n: number) => historyHref(`${moduleHrefs.visitors}/historial`, search, n);

  return (
    <>
      {/* * En el celular, las fechas lado a lado (caben) y el buscador y el botón a lo ancho. */}
      <search>
        <form className="grid grid-cols-2 gap-3 rounded-3xl bg-surface p-4 *:min-w-0 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end sm:p-6">
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="history-search" className="mb-1 block text-sm font-semibold">
              Qué buscas
            </label>
            <ClearableInput
              id="history-search"
              clearLabel="Borrar la búsqueda"
              name="buscar"
              type="search"
              defaultValue={query}
              placeholder="Patente, nombre, RUT o vivienda"
              className="h-12 w-full rounded-xl border border-control bg-background px-3 text-base"
            />
          </div>
          <DateField
            id="history-from"
            className="sm:w-56"
            name="desde"
            label="Desde"
            defaultValue={from}
            max={today}
            today={today}
          />
          <DateField
            id="history-to"
            className="sm:w-56"
            name="hasta"
            label="Hasta"
            defaultValue={to}
            max={today}
            today={today}
          />
          <button type="submit" className={`${buttonClass("primary")} col-span-2 sm:col-span-1`}>
            Buscar
          </button>
        </form>
      </search>

      <section aria-labelledby="resultados" className="space-y-3">
        <HistoryResultsHeading count={found.length} noun={["visita", "visitas"]} from={from} to={to} />
        {entries.length === MAX_RESULTS && (
          <p role="status" className="text-sm text-muted">
            Se muestran las {MAX_RESULTS} más recientes del período: acota las fechas para ver las anteriores.
          </p>
        )}
        {/* * Al cambiar de página, la lista muestra su esqueleto mientras carga. */}
        <PendingNavigation>
          <PendingContent fallback={<SkeletonList rows={4} />}>
            <VisitorEntryList
              items={visitorEntryItems(pageSlice(found, page, PAGE_SIZE.list), units, now, {
                withRut: true,
                conciergeNames,
              })}
              emptyText="No hay visitas que coincidan."
              emptyHint="Prueba con otras fechas u otra búsqueda."
            />
          </PendingContent>
          <Pagination page={page} pageCount={pages} hrefFor={hrefFor} />
        </PendingNavigation>
      </section>
    </>
  );
}
