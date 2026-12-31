import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getBoothTerm, getConciergeNames, getEnabledFeatures, getParcels, getLivingPeople, getUnits } from "@/lib/data";
import { historyHref, parseHistorySearch } from "@/lib/history";
import { PAGE_SIZE, pageCount, pageSlice, parsePage } from "@/lib/pagination";
import { can } from "@/lib/roles";
import { matchesSearch, searchWords } from "@/lib/search";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ParcelList } from "@/components/parcels/ParcelList";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { DateField } from "@/components/ui/DateField";
import { HistoryResultsHeading, HistorySkeleton } from "@/components/ui/HistoryResults";
import { TextField } from "@/components/ui/FormField";
import { Pagination } from "@/components/ui/Pagination";
import { PendingContent, PendingNavigation } from "@/components/ui/PendingNavigation";
import { SkeletonList } from "@/components/ui/Skeleton";
import { closeParcelAction, correctParcelAction, deliverParcelAction, noteParcelAction } from "../actions";
import { PARCELS_HREF, parcelItem, parcelPeople, parcelViewer } from "../view";

export const metadata: Metadata = {
  title: "Historial de encomiendas",
};

/** Días que muestra si no se eligen fechas: una consulta por un paquete suele ser del último mes. */
const DEFAULT_DAYS = 30;

/** Todas las encomiendas recibidas, con búsqueda, para la conserjería y la administración. */
export default function ParcelHistoryPage({ searchParams }: PageProps<"/encomiendas/historial">) {
  if (!site.modules.parcels) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={PARCELS_HREF} to={site.labels.parcels} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Historial de encomiendas</h1>
        <p className="mt-1 text-muted">Cuándo llegó cada una y quién la retiró. Las fechas son las de llegada.</p>
      </header>
      <Suspense fallback={<HistorySkeleton />}>
        <HistoryContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function HistoryContent({ searchParams }: Pick<PageProps<"/encomiendas/historial">, "searchParams">) {
  const [session, now, modules, features, params] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    getEnabledFeatures(),
    searchParams,
  ]);
  if (!modules.parcels || !can(session.resident, "parcels:manage")) notFound();

  const search = parseHistorySearch(params, { now, timeZone: site.timeZone, defaultDays: DEFAULT_DAYS });
  const { from, to, today, query, range } = search;
  const [parcels, units, people, term, conciergeNames] = await Promise.all([
    range ? getParcels({ viewer: parcelViewer(session), ...range }) : [],
    getUnits(),
    getLivingPeople(),
    getBoothTerm(),
    features.conciergeShift ? getConciergeNames() : undefined,
  ]);
  const words = searchWords(query);
  const found = parcels
    .map((parcel) => parcelItem(parcel, { units, now, people, conciergeNames, term }))
    .filter((item) => matchesSearch(item.searchText, words));
  const pages = pageCount(found.length, PAGE_SIZE.list);
  const page = parsePage(params.pagina, pages);
  const hrefFor = (n: number) => historyHref(`${PARCELS_HREF}/historial`, search, n);

  return (
    <>
      {/* * En el celular, las fechas lado a lado (caben) y el buscador y el botón a lo ancho. */}
      <search>
        <form className="grid grid-cols-2 gap-3 rounded-3xl bg-surface p-4 *:min-w-0 sm:p-6">
          <TextField
            id="parcel-history-search"
            name="buscar"
            type="search"
            label="Qué buscas"
            placeholder="Casa, nombre o empresa"
            clearLabel="Borrar la búsqueda"
            defaultValue={query}
            className="col-span-2"
          />
          <DateField
            id="parcel-history-from"
            name="desde"
            label="Desde"
            max={today}
            today={today}
            defaultValue={from}
          />
          <DateField id="parcel-history-to" name="hasta" label="Hasta" max={today} today={today} defaultValue={to} />
          <button type="submit" className={`${buttonClass("primary")} col-span-2 sm:justify-self-start`}>
            Buscar
          </button>
        </form>
      </search>

      <section aria-labelledby="resultados" className="space-y-3">
        <HistoryResultsHeading count={found.length} noun={["encomienda", "encomiendas"]} from={from} to={to} />
        {/* * Al cambiar de página, la lista muestra su esqueleto mientras carga. */}
        <PendingNavigation>
          <PendingContent fallback={<SkeletonList rows={4} />}>
            <ParcelList
              items={pageSlice(found, page, PAGE_SIZE.list)}
              emptyText="No hay encomiendas que coincidan"
              emptyHint="Prueba con otras fechas u otra búsqueda."
              staff={{
                units: units.map(({ id, label }) => ({ value: id, label })),
                people: parcelPeople(people),
                intercom: features.intercom,
                deliver: deliverParcelAction,
                correct: correctParcelAction,
                close: closeParcelAction,
                note: noteParcelAction,
              }}
            />
          </PendingContent>
          <Pagination page={page} pageCount={pages} hrefFor={hrefFor} />
        </PendingNavigation>
      </section>
    </>
  );
}
