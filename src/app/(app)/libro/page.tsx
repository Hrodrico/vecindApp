import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { panelIds } from "@/lib/collapsible-panels";
import {
  getBoothTerm,
  getConciergeNames,
  getConciergeSettings,
  getEnabledFeatures,
  getEnabledModules,
  getLogbookEntries,
  getLogbookPhrases,
  getOpenLogbookComplaints,
  getUnits,
} from "@/lib/data";
import { addDays, dayLabel } from "@/lib/datetime";
import {
  filterLogbook,
  groupByShift,
  logbookDayOf,
  logbookDayRange,
  logbookFilters,
  parseLogbookDay,
  parseLogbookFilter,
} from "@/lib/logbook";
import { ADMIN_HREF, LOGBOOK_PHRASES_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { LogbookComposer } from "@/components/logbook/LogbookComposer";
import { LogbookDayPicker } from "@/components/logbook/LogbookDayPicker";
import { LogbookEntryCard } from "@/components/logbook/LogbookEntryCard";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { filterChipClass, filterLabelClass } from "@/components/ui/filter-styles";
import { BookIcon, ChevronLeftIcon, ChevronRightIcon, PencilIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import { PendingContent, PendingLink, PendingNavigation } from "@/components/ui/PendingNavigation";
import { Skeleton, SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { BoothText } from "../booth-text";
import { addLogbookEntryAction, uploadLogbookPhotoAction } from "./actions";
import { LOGBOOK_HREF, logbookItem, logbookListHref } from "./view";

export const metadata: Metadata = {
  title: site.labels.logbook,
};

/** Libro de novedades de la caseta: lo que se anota en cada turno, por día y turno, y los reclamos abiertos. */
export default function LogbookPage({ searchParams }: PageProps<"/libro">) {
  if (!site.modules.logbook) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.logbook}</h1>
        <p className="mt-1 text-muted">
          <BoothText>Lo que pasa en cada turno de la conserjería. Los vecinos no lo ven.</BoothText>
        </p>
      </header>
      <Suspense fallback={<LogbookSkeleton />}>
        <LogbookContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

const longDay = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(site.locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, date));
};

async function LogbookContent({ searchParams }: Pick<PageProps<"/libro">, "searchParams">) {
  const [{ resident }, now, modules, params] = await Promise.all([
    getSession(),
    getNow(),
    getEnabledModules(),
    searchParams,
  ]);
  if (!can(resident, "logbook:view")) notFound();
  if (!modules.logbook) {
    return (
      <Alert severity="info" role="status">
        El libro de novedades está desactivado por la administración.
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

  const settings = await getConciergeSettings();
  const today = logbookDayOf(now, settings.shiftTimes, site.timeZone);
  const day = parseLogbookDay(typeof params.dia === "string" ? params.dia : undefined, today);
  const filter = parseLogbookFilter(typeof params.tipo === "string" ? params.tipo : undefined);
  const { from, to } = logbookDayRange(day, settings.shiftTimes, site.timeZone);
  const writer = can(resident, "logbook:write");
  const [entries, open, phrases, units, term, features] = await Promise.all([
    getLogbookEntries({ from: from.toISOString(), to: to.toISOString() }),
    getOpenLogbookComplaints(),
    writer ? getLogbookPhrases() : [],
    getUnits(),
    getBoothTerm(),
    getEnabledFeatures(),
  ]);
  const conciergeNames = features.conciergeShift ? await getConciergeNames() : undefined;
  const context = { term, units, conciergeNames };
  const shifts = groupByShift(filterLogbook(entries, filter), settings.shiftTimes, site.timeZone);
  const unitOptions = units.map((unit) => ({ value: unit.id, label: unit.label }));
  const filterSlug = logbookFilters.find((option) => option.value === filter)?.slug;
  const previous = addDays(day, -1);
  const next = addDays(day, 1);

  return (
    <>
      <PageTools
        label="Herramientas del libro"
        items={
          can(resident, "logbook:phrases")
            ? [{ href: LOGBOOK_PHRASES_HREF, label: "Frases rápidas", icon: <PencilIcon /> }]
            : []
        }
      />

      {writer && (
        <CollapsiblePanel id={panelIds.logbookEntry} title="Anotar en el libro" size="section">
          <LogbookComposer
            addAction={addLogbookEntryAction}
            uploadAction={uploadLogbookPhotoAction}
            phrases={phrases.map(({ text, notes }) => ({ text, notes }))}
            units={unitOptions}
            rules={site.logbook}
            timeZone={site.timeZone}
            locale={site.locale}
          />
        </CollapsiblePanel>
      )}

      {open.length > 0 && (
        <section aria-labelledby="open-complaints" className="space-y-3">
          <h2 id="open-complaints" className="text-lg font-semibold">
            Reclamos abiertos ({open.length})
          </h2>
          <ul aria-label="Reclamos abiertos" className="space-y-3">
            {open.map((entry) => (
              <li key={entry.id}>
                <LogbookEntryCard item={logbookItem(entry, { ...context, withDay: true })} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <PendingNavigation>
        <section aria-labelledby="logbook-day" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <PendingLink
              href={logbookListHref(previous, today, filter)}
              aria-label="Día anterior"
              className={buttonClass("secondary", "sm")}
            >
              <ChevronLeftIcon aria-hidden className="h-4 w-4" />
              <span className="hidden sm:inline">Anterior</span>
            </PendingLink>
            <LogbookDayPicker
              day={day}
              today={today}
              label={day === today ? `Hoy, ${longDay(day)}` : longDay(day)}
              path={LOGBOOK_HREF}
              params={filterSlug ? { tipo: filterSlug } : {}}
              headingId="logbook-day"
            />
            {day < today ? (
              <PendingLink
                href={logbookListHref(next, today, filter)}
                aria-label="Día siguiente"
                className={buttonClass("secondary", "sm")}
              >
                <span className="hidden sm:inline">Siguiente</span>
                <ChevronRightIcon aria-hidden className="h-4 w-4" />
              </PendingLink>
            ) : (
              // * Hoy no tiene día siguiente: el espacio mantiene el título al centro.
              <span aria-hidden className="w-11 sm:w-28" />
            )}
          </div>

          <nav aria-label="Filtrar por tipo" className="flex items-start gap-2">
            <span aria-hidden className={filterLabelClass}>
              Tipo
            </span>
            <div className="flex flex-wrap gap-2">
              {logbookFilters.map((option) => (
                <PendingLink
                  key={option.value}
                  href={logbookListHref(day, today, option.value)}
                  aria-current={option.value === filter ? "page" : undefined}
                  className={filterChipClass(option.value === filter)}
                >
                  {option.label}
                </PendingLink>
              ))}
            </div>
          </nav>

          <PendingContent
            fallback={
              <SkeletonPage label="Cargando el libro…">
                <SkeletonList rows={4} />
              </SkeletonPage>
            }
          >
            {shifts.length === 0 ? (
              <EmptyState
                icon={<BookIcon />}
                title={filter === "complaint" ? "Sin reclamos este día" : "Nada anotado este día"}
                description={
                  writer && day === today
                    ? "Anota lo que pase en el turno: rondas, novedades y reclamos."
                    : `Prueba con el día anterior (${dayLabel(previous, today, site.locale)}).`
                }
              />
            ) : (
              <div className="space-y-6">
                {shifts.map((shift) => (
                  <section key={shift.startsAt} aria-label={`Turno ${shift.label}`} className="space-y-3">
                    <h3 className="text-sm font-semibold text-muted">Turno {shift.label}</h3>
                    <ul className="space-y-3">
                      {shift.entries.map((entry) => (
                        <li key={entry.id}>
                          <LogbookEntryCard item={logbookItem(entry, context)} headingLevel={4} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </PendingContent>
        </section>
      </PendingNavigation>
    </>
  );
}

function LogbookSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={3} />
      </SkeletonSection>
      <Skeleton className="h-11 w-full rounded-full" />
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
