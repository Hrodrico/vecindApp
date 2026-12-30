import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { panelIds } from "@/lib/collapsible-panels";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModuleOff } from "@/app/(app)/ModuleOff";
import { site } from "@/lib/site";
import {
  getConciergeNames,
  getEnabledFeatures,
  getFrequentVisitors,
  getPeople,
  getParkingReservations,
  getParkingRules,
  getUnitVisitorEntries,
  getUnits,
  getVisitorEntries,
  getVisitorPasses,
  getBoothTerm,
} from "@/lib/data";
import { frequentRelationLabels, frequentVisitorName } from "@/lib/frequent-visitors";
import { localDate, startOfLocalDay } from "@/lib/datetime";
import { ADMIN_HREF, FREQUENT_VISITORS_HREF, VISITOR_HISTORY_HREF, VISITOR_PASSES_HREF } from "@/lib/navigation";
import { isUnitHolder } from "@/lib/residents";
import { can } from "@/lib/roles";
import { passAwaited } from "@/lib/visitor-passes";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import {
  MAX_VISITOR_NOTE,
  visitorKindAllowsUnidentified,
  visitorKindCountsTowardLimit,
  visitorKindHints,
  visitorKindLabels,
  visitorKinds,
  visitorParkingLabels,
  visitorParkingOptions,
} from "@/lib/visitors";
import { Container } from "@/components/layout/Container";
import { VisitorEntryForm } from "@/components/visitors/VisitorEntryForm";
import { StayAlert } from "@/components/visitors/StayAlert";
import { VisitorEntryList } from "@/components/visitors/VisitorEntryList";
import { ChevronDownIcon, ChevronRightIcon, ClockIcon, FileTextIcon, QrIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import { RefreshAt } from "@/components/ui/RefreshAt";
import { RefreshOnReturn } from "@/components/ui/RefreshOnReturn";
import {
  extendVisitorStayAction,
  findUnitVisitorsAction,
  findVisitorAction,
  registerVisitorAction,
  registerVisitorExitAction,
} from "../actions";
import { findVisitorPassAction } from "./autorizadas/actions";
import { expectedPass } from "./autorizadas/view";
import { reservationsFromFor, spotOptions, stayAlerts, stayChanges, unitLoads, visitorEntryItems } from "./view";
import { parkingChanges } from "@/lib/parking";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { boothText } from "@/lib/booth-terms";

export const metadata: Metadata = {
  title: site.labels.visitors,
};

const DAY = 24 * 60 * 60_000;
/** El vecino ve las visitas de su vivienda de los últimos días (el registro completo dura 12 meses). */
const RESIDENT_HISTORY_DAYS = 30;

export default function VisitorsPage() {
  if (!site.modules.visitors) notFound();

  return (
    <Container className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.visitors}</h1>
        <p className="mt-1 text-muted">Quién entra al condominio, a qué vivienda va y dónde deja el vehículo.</p>
      </header>
      <Suspense fallback={<VisitorsSkeleton />}>
        <VisitorsContent />
      </Suspense>
    </Container>
  );
}

async function VisitorsContent() {
  const [{ resident, unit }, now, modules, features] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    getEnabledFeatures(),
  ]);
  if (!modules.visitors) {
    return (
      <ModuleOff resident={resident}>
        El registro de visitas está desactivado por la administración.
        {can(resident, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlo en Administración
            </Link>
          </>
        )}
      </ModuleOff>
    );
  }

  if (can(resident, "visitors:manage"))
    return (
      <StaffView now={now} authorizes={features.visitorsPass && Boolean(unit) && isUnitHolder(resident.relation)} />
    );
  if (!unit) notFound();

  // * Vista del vecino: solo las visitas de su vivienda, sin RUT, documento, teléfono ni notas (unit_visitor_entries).
  const [entries, units, term] = await Promise.all([
    getUnitVisitorEntries(unit.id, new Date(now.getTime() - RESIDENT_HISTORY_DAYS * DAY)),
    getUnits(),
    getBoothTerm(),
  ]);
  const t = (text: string) => boothText(text, term);
  // * Las reservas que ocupan sus visitas son de su vivienda: con ellas ve el plazo de quienes siguen dentro.
  const inside = entries.filter((entry) => !entry.exitedAt);
  const reservations = await getParkingReservations({ unitId: unit.id, from: reservationsFromFor(inside, now) });
  return (
    <>
      <RefreshAt at={stayChanges(inside, reservations, now)} />
      {((features.visitorsPass && isUnitHolder(resident.relation)) || features.visitorsFrequent) && (
        <div className="grid gap-3 lg:grid-cols-2">
          {features.visitorsPass && isUnitHolder(resident.relation) && (
            <AccessLink
              href={VISITOR_PASSES_HREF}
              title="Autorizar una visita o empresa"
              detail={t("Deja listos los datos de quien esperas y la conserjería no tendrá que pedírselos.")}
            />
          )}
          {features.visitorsFrequent && (
            <AccessLink
              href={FREQUENT_VISITORS_HREF}
              title="Visitas frecuentes"
              detail={t(
                `Quién entra a ${unit.label} sin que la conserjería la anuncie (familia, trabajadora de casa particular).`,
              )}
            />
          )}
        </div>
      )}
      <section aria-labelledby="visitas-vivienda" className="space-y-3">
        <h2 id="visitas-vivienda" className="text-lg font-semibold">
          Visitas a {unit.label}
        </h2>
        <p className="text-sm text-muted">
          {t(`Las registradas por la conserjería en los últimos ${RESIDENT_HISTORY_DAYS} días.`)}
        </p>
        <VisitorEntryList
          items={visitorEntryItems(entries, units, now, { withRut: false, reservations, audience: "resident", term })}
          ownUnit
          emptyText="Sin visitas en los últimos días."
          emptyHint={t("Cuando la conserjería registre una visita a tu vivienda, la verás aquí.")}
        />
      </section>
    </>
  );
}

/** Otra página del módulo, en una tarjeta que se toca entera. */
function AccessLink({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
    >
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}

/** `authorizes`: el super administrador con vivienda también autoriza las visitas de su casa. */
async function StaffView({ now, authorizes }: { now: Date; authorizes: boolean }) {
  const [inside, today, units, features, { maxActivePerUnit }] = await Promise.all([
    getVisitorEntries({ open: true }),
    getVisitorEntries({ from: startOfLocalDay(now, site.timeZone) }),
    getUnits(),
    getEnabledFeatures(),
    getParkingRules(),
  ]);
  // * Libro de visitas frecuentes (aprobadas): el formulario avisa si quien llega entra sin anunciarse.
  const frequent = features.visitorsFrequent ? await getFrequentVisitors({ statuses: ["approved"] }) : [];
  /**
   * * El personal ve las reservas de todas las viviendas: qué estacionamiento está libre, cuántas
   * * tiene cada vivienda y el plazo de quienes siguen dentro (desde que entró el primero).
   */
  const reservations = await getParkingReservations({ from: reservationsFromFor(inside, now) });
  // * Autorizadas para hoy que aún no llegan, por casa, con a quién llamar.
  const day = localDate(now, site.timeZone);
  const passes = features.visitorsPass
    ? (await getVisitorPasses({ from: day, to: day })).filter((pass) => passAwaited(pass, day))
    : [];
  const people = passes.length > 0 ? await getPeople() : [];
  const expected = passes
    .map((pass) => expectedPass(pass, units, people))
    .toSorted((a, b) => a.unitLabel.localeCompare(b.unitLabel, "es", { numeric: true }));
  const left = today.filter((entry) => entry.exitedAt);
  const alerts = stayAlerts(inside, reservations, now);
  // * Conserje de turno: apagado, todo queda a nombre de Conserjería (lo registrado se conserva).
  const conciergeNames = features.conciergeShift ? await getConciergeNames() : undefined;

  return (
    <>
      {features.visitorsPass && <RefreshOnReturn />}
      {/* * El plazo de quienes siguen dentro y los estacionamientos libres del formulario cambian con la hora. */}
      <RefreshAt at={[...stayChanges(inside, reservations, now), ...parkingChanges(reservations, now)]} />
      <PageTools
        label="Herramientas de visitas"
        items={[
          ...(authorizes
            ? [{ href: VISITOR_PASSES_HREF, label: "Autorizar una visita o empresa", icon: <QrIcon /> }]
            : []),
          ...(features.visitorsFrequent
            ? [{ href: FREQUENT_VISITORS_HREF, label: "Libro de visitas frecuentes", icon: <FileTextIcon /> }]
            : []),
          { href: VISITOR_HISTORY_HREF, label: "Historial de visitas", icon: <ClockIcon /> },
          // * Registrar salidas es la mitad del trabajo de la caseta: en el celular la lista queda bajo todo el formulario.
          { href: "#dentro", label: `Dentro del condominio (${inside.length})`, icon: <ChevronDownIcon /> },
        ]}
      />
      {/* * La tarea diaria de la caseta: parte abierta y se puede minimizar para ver quién está dentro. */}
      <CollapsiblePanel id={panelIds.visitorEntry} title="Registrar ingreso" size="section">
        <VisitorEntryForm
          units={units.map(({ id, label }) => ({ value: id, label }))}
          kinds={visitorKinds.map((kind) => ({
            value: kind,
            label: visitorKindLabels[kind],
            hint: visitorKindHints[kind],
            countsTowardLimit: visitorKindCountsTowardLimit[kind],
            allowsUnidentified: visitorKindAllowsUnidentified[kind],
            asksCompany: kind === "contractor",
          }))}
          parkingOptions={visitorParkingOptions.map((option) => ({
            value: option,
            label: visitorParkingLabels[option],
          }))}
          spots={spotOptions(reservations, now, inside)}
          unitLoads={unitLoads(units, reservations, now)}
          maxPerUnit={maxActivePerUnit}
          idScan={features.visitorsIdScan}
          action={registerVisitorAction}
          findAction={findVisitorAction}
          unitVisitorsAction={findUnitVisitorsAction}
          passes={features.visitorsPass ? { expected, findAction: findVisitorPassAction } : undefined}
          phone={site.visitors.phone}
          intercom={features.intercom}
          frequentVisitors={frequent.map((visitor) => ({
            unitId: visitor.unitId,
            status: visitor.status,
            rut: visitor.rut,
            foreignId: visitor.foreignId,
            plates: visitor.plates,
            label: [frequentVisitorName(visitor), visitor.relation && frequentRelationLabels[visitor.relation]]
              .filter(Boolean)
              .join(" · "),
          }))}
        />
      </CollapsiblePanel>

      <section aria-labelledby="dentro" className="scroll-mt-24 space-y-3">
        <h2 id="dentro" className="text-lg font-semibold">
          Dentro del condominio <span className="font-normal text-muted">({inside.length})</span>
        </h2>
        <StayAlert
          {...alerts}
          hint="Avisa a la vivienda y, si ya venció, a la administración. Luego registra la salida o extiende el plazo."
        />
        <VisitorEntryList
          items={visitorEntryItems(inside, units, now, { withRut: true, reservations, conciergeNames })}
          emptyText="No hay visitas dentro del condominio."
          exitAction={registerVisitorExitAction}
          searchLabel="Buscar por patente, nombre, RUT o vivienda"
          extendAction={extendVisitorStayAction}
          extendOptions={site.visitors.extendHourOptions.map((hours) => ({
            value: String(hours),
            label: `${hours} h`,
          }))}
          maxNoteLength={MAX_VISITOR_NOTE}
        />
      </section>

      <section aria-labelledby="salidas-hoy" className="space-y-3">
        <h2 id="salidas-hoy" className="text-lg font-semibold">
          Salidas de hoy
        </h2>
        <VisitorEntryList
          items={visitorEntryItems(left, units, now, { withRut: true, conciergeNames })}
          emptyText="Nadie ha salido hoy."
        />
      </section>
    </>
  );
}

function VisitorsSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={5} />
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonList rows={2} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
