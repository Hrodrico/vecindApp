import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { boothText } from "@/lib/booth-terms";
import {
  CONCIERGE_SHIFTS_PERMISSION,
  addMonths,
  parseShiftMonth,
  shiftHistoryRange,
  shiftSlots,
  shiftsOfMonth,
  totalsByConcierge,
} from "@/lib/concierge-shifts";
import { conciergeName } from "@/lib/concierges";
import {
  getBoothTerm,
  getConcierges,
  getConciergeSettings,
  getConciergeShiftHistory,
  getContractedToggles,
} from "@/lib/data";
import { formatMonthValue, localDate } from "@/lib/datetime";
import { CONCIERGES_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { site } from "@/lib/site";
import { ShiftDayList } from "@/components/concierge/ShiftDayList";
import { ShiftDistribution } from "@/components/concierge/ShiftDistribution";
import { Container } from "@/components/layout/Container";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { filterLabelClass } from "@/components/ui/filter-styles";
import { ChevronLeftIcon, ChevronRightIcon, ClockIcon } from "@/components/ui/icons";
import { PendingContent, PendingLink, PendingNavigation, PendingSelect } from "@/components/ui/PendingNavigation";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { BoothText } from "../../../booth-text";
import { distributionRows, shiftDays, shiftsHref } from "./view";

export const metadata: Metadata = {
  title: "Turnos de la caseta",
};

type Search = Pick<PageProps<"/administracion/conserjes/turnos">, "searchParams">;

/** Turnos de la caseta por mes: cómo se repartieron y quién cubrió cada uno. Solo la administración. */
export default function ConciergeShiftsPage({ searchParams }: PageProps<"/administracion/conserjes/turnos">) {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <Suspense fallback={<BackLink href={CONCIERGES_HREF} to="Personal de la caseta" />}>
          <BackToConcierges />
        </Suspense>
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Turnos de la caseta</h1>
        <p className="mt-1 text-muted">
          <BoothText>
            Lo que trabajó cada conserje, desde que se identificó hasta que terminó su turno. No es una planificación.
          </BoothText>
        </p>
      </header>
      <Suspense fallback={<ShiftsSkeleton />}>
        <ShiftsContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function BackToConcierges() {
  return <BackLink href={CONCIERGES_HREF} to={boothText("Conserjes de la caseta", await getBoothTerm())} />;
}

async function ShiftsContent({ searchParams }: Search) {
  const [{ resident }, contracted, now, params] = await Promise.all([
    getSession(),
    getContractedToggles(),
    getNow(),
    searchParams,
  ]);
  if (!contracted.features.conciergeShift || !can(resident, CONCIERGE_SHIFTS_PERMISSION)) notFound();

  const { timeZone, locale } = site;
  const today = localDate(now, timeZone);
  const current = today.slice(0, 7);
  const month = parseShiftMonth(params.mes, current);
  const range = shiftHistoryRange(month, timeZone);
  const [history, concierges, { shiftTimes }, term] = await Promise.all([
    getConciergeShiftHistory({ from: range.from.toISOString(), to: range.to.toISOString() }),
    getConcierges(),
    getConciergeSettings(),
    getBoothTerm(),
  ]);
  const t = (text: string) => boothText(text, term);
  const chosen = concierges.find(({ id }) => id === params.conserje);
  const schedule = { shiftTimes, timeZone, now };

  const ofMonth = shiftsOfMonth(history.shifts, month, timeZone);
  // * De una persona, solo los suyos que cuentan en el mes: así la lista calza con su total.
  const own = chosen && ofMonth.filter(({ conciergeId }) => conciergeId === chosen.id);
  const totals = totalsByConcierge(ofMonth, schedule);
  const rows = distributionRows(totals, chosen ? undefined : (id) => shiftsHref(month, current, id)).filter(
    ({ id }) => !chosen || id === chosen.id,
  );
  const allSlots = shiftSlots(own ?? history.shifts, month, history.firstShiftAt, schedule);
  const slots = chosen ? allSlots.filter(({ shifts }) => shifts.length > 0) : allSlots;
  const unidentified = slots.filter((slot) => slot.shifts.length === 0 && !slot.current).length;

  const firstMonth = history.firstShiftAt && localDate(new Date(history.firstShiftAt), timeZone).slice(0, 7);
  const previous = firstMonth && month > firstMonth ? addMonths(month, -1) : null;
  const next = month < current ? addMonths(month, 1) : null;
  const monthName = formatMonthValue(month, locale);
  const options = [
    { value: "", label: "Todos", href: shiftsHref(month, current) },
    ...concierges
      .map((concierge) => ({
        value: concierge.id,
        label: conciergeName(concierge),
        href: shiftsHref(month, current, concierge.id),
      }))
      .toSorted((a, b) => a.label.localeCompare(b.label, "es")),
  ];
  // * Sin mes anterior o siguiente, el espacio mantiene el título al centro.
  const gap = <span aria-hidden className="w-11 sm:w-28" />;

  return (
    <PendingNavigation>
      <div className="space-y-6">
        <nav aria-label="Mes" className="flex items-center justify-between gap-2">
          {previous ? (
            <PendingLink
              href={shiftsHref(previous, current, chosen?.id)}
              aria-label="Mes anterior"
              className={buttonClass("secondary", "sm")}
            >
              <ChevronLeftIcon aria-hidden className="h-4 w-4" />
              <span className="hidden sm:inline">Anterior</span>
            </PendingLink>
          ) : (
            gap
          )}
          <h2 className="text-center text-lg font-semibold">{monthName}</h2>
          {next ? (
            <PendingLink
              href={shiftsHref(next, current, chosen?.id)}
              aria-label="Mes siguiente"
              className={buttonClass("secondary", "sm")}
            >
              <span className="hidden sm:inline">Siguiente</span>
              <ChevronRightIcon aria-hidden className="h-4 w-4" />
            </PendingLink>
          ) : (
            gap
          )}
        </nav>

        <PendingSelect
          id="shifts-concierge"
          label={t("Conserje")}
          name="conserje"
          value={chosen?.id ?? ""}
          options={options}
          hidden={month === current ? {} : { mes: month }}
          labelClassName={filterLabelClass}
        />

        <PendingContent
          fallback={
            <SkeletonPage label="Cargando los turnos…">
              <SkeletonList rows={4} />
            </SkeletonPage>
          }
        >
          {rows.length === 0 && slots.length === 0 ? (
            <EmptyState
              icon={<ClockIcon />}
              title="Sin turnos en este mes"
              description={t(
                chosen
                  ? `${conciergeName(chosen)} no se identificó en la caseta en ${monthName.toLowerCase()}.`
                  : "Aparecen aquí cuando los conserjes se identifican en la caseta.",
              )}
            />
          ) : (
            <div className="space-y-8">
              {rows.length > 0 && (
                <section aria-labelledby="shifts-distribution" className="space-y-3">
                  <h2 id="shifts-distribution" className="text-lg font-semibold">
                    {chosen ? "Su mes" : "Cómo se repartieron"}
                  </h2>
                  <ShiftDistribution
                    nameLabel={t("Conserje")}
                    caption={t(`Turnos y horas de cada conserje en ${monthName.toLowerCase()}`)}
                    rows={rows}
                    showNight={shiftTimes.length > 1}
                  />
                </section>
              )}
              <section aria-labelledby="shifts-days" className="space-y-3">
                <div>
                  <h2 id="shifts-days" className="text-lg font-semibold">
                    Día por día
                  </h2>
                  {unidentified > 0 && (
                    <p className="text-sm text-muted">
                      {unidentified === 1
                        ? "En 1 turno nadie se identificó."
                        : `En ${unidentified} turnos nadie se identificó.`}{" "}
                      No significa que la caseta estuviera sola.
                    </p>
                  )}
                </div>
                <ShiftDayList days={shiftDays(slots, today, now)} label={`Turnos de ${monthName.toLowerCase()}`} />
              </section>
            </div>
          )}
        </PendingContent>
      </div>
    </PendingNavigation>
  );
}

function ShiftsSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-11 w-full rounded-full" />
      <Skeleton className="h-40 rounded-2xl" />
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
