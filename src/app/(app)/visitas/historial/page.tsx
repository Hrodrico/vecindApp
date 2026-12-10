import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getConciergeNames, getEnabledFeatures, getUnits, getVisitorEntries } from "@/lib/data";
import { addDays, localDate, zonedToUtc } from "@/lib/datetime";
import { moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { matchesVisitorQuery } from "@/lib/visitors";
import { Container } from "@/components/layout/Container";
import { VisitorEntryList } from "@/components/visitors/VisitorEntryList";
import { visitorEntryItems } from "../view";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { ClearableInput } from "@/components/ui/ClearableInput";
import { BackLink } from "@/components/ui/BackLink";

export const metadata: Metadata = {
  title: "Historial de visitas",
};

/** Días que muestra el historial si no se eligen fechas. */
const DEFAULT_DAYS = 7;
/** Tope de ingresos por consulta: con más, se pide acotar las fechas o la búsqueda. */
const MAX_RESULTS = 500;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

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
  if (!modules.visitors || !can(resident.role, "visitors:manage")) notFound();

  const today = localDate(now, site.timeZone);
  const param = (name: string) => (typeof params[name] === "string" ? (params[name] as string) : "");
  const to = DATE.test(param("hasta")) ? param("hasta") : today;
  const from = DATE.test(param("desde")) ? param("desde") : addDays(to, -(DEFAULT_DAYS - 1));
  const query = param("buscar").trim().slice(0, 80);

  // * Días completos en la zona del condominio: desde las 00:00 de "desde" hasta las 00:00 del día siguiente a "hasta".
  const fromDate = zonedToUtc(from, "00:00", site.timeZone);
  const toDate = zonedToUtc(addDays(to, 1), "00:00", site.timeZone);
  const [entries, units, conciergeNames] = await Promise.all([
    fromDate && toDate && fromDate < toDate
      ? getVisitorEntries({ from: fromDate, to: toDate, limit: MAX_RESULTS })
      : [],
    getUnits(),
    features.conciergeShift ? getConciergeNames() : undefined,
  ]);
  const unitLabel = (id: string) => units.find((unit) => unit.id === id)?.label ?? id;
  const found = query ? entries.filter((entry) => matchesVisitorQuery(entry, unitLabel(entry.unitId), query)) : entries;

  return (
    <>
      {/* * En el celular, las fechas lado a lado (caben) y el buscador y el botón a lo ancho. */}
      <form className="grid grid-cols-2 gap-3 rounded-3xl bg-surface p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end sm:p-6">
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
            className="h-12 w-full rounded-xl border border-border bg-background px-3 text-base"
          />
        </div>
        <div>
          <label htmlFor="history-from" className="mb-1 block text-sm font-semibold">
            Desde
          </label>
          <input
            id="history-from"
            name="desde"
            type="date"
            defaultValue={from}
            max={today}
            className="h-12 w-full rounded-xl border border-border bg-background px-3 text-base"
          />
        </div>
        <div>
          <label htmlFor="history-to" className="mb-1 block text-sm font-semibold">
            Hasta
          </label>
          <input
            id="history-to"
            name="hasta"
            type="date"
            defaultValue={to}
            max={today}
            className="h-12 w-full rounded-xl border border-border bg-background px-3 text-base"
          />
        </div>
        <button
          type="submit"
          className="col-span-2 h-12 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none sm:col-span-1"
        >
          Buscar
        </button>
      </form>

      <section aria-labelledby="resultados" className="space-y-3">
        <h2 id="resultados" className="text-lg font-semibold">
          {found.length === 1 ? "1 visita" : `${found.length} visitas`}{" "}
          <span className="font-normal text-muted">
            del {from.split("-").reverse().join("/")} al {to.split("-").reverse().join("/")}
          </span>
        </h2>
        {entries.length === MAX_RESULTS && (
          <p role="status" className="text-sm text-muted">
            Se muestran las {MAX_RESULTS} más recientes del período: acota las fechas para ver las anteriores.
          </p>
        )}
        <VisitorEntryList
          items={visitorEntryItems(found, units, now, { withRut: true, conciergeNames })}
          emptyText="No hay visitas que coincidan."
          emptyHint="Prueba con otras fechas u otra búsqueda."
        />
      </section>
    </>
  );
}

function HistorySkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={2} />
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonList rows={4} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
