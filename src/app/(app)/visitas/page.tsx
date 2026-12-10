import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { panelIds } from "@/lib/collapsible-panels";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  getConciergeNames,
  getEnabledFeatures,
  getFrequentVisitors,
  getParkingReservations,
  getUnits,
  getVisitorEntries,
  getBoothTerm,
} from "@/lib/data";
import { frequentRelationLabels, frequentVisitorName } from "@/lib/frequent-visitors";
import { startOfLocalDay } from "@/lib/datetime";
import { ADMIN_HREF, FREQUENT_VISITORS_HREF, VISITOR_HISTORY_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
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
import { ChevronDownIcon, ChevronRightIcon, ClockIcon, FileTextIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import {
  extendVisitorStayAction,
  findVisitorAction,
  registerVisitorAction,
  registerVisitorExitAction,
} from "../actions";
import { reservationsFromFor, spotOptions, stayAlerts, unitLoads, visitorEntryItems } from "./view";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";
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
      <Alert severity="info" role="status">
        El registro de visitas está desactivado por la administración.
        {can(resident.role, "modules:manage") && (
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

  if (can(resident.role, "visitors:manage")) return <StaffView now={now} />;
  if (!unit) notFound();

  // * Vista del vecino: solo las visitas de su vivienda (en la base lo asegura RLS) y sin el RUT.
  const [entries, units, term] = await Promise.all([
    getVisitorEntries({ unitId: unit.id, from: new Date(now.getTime() - RESIDENT_HISTORY_DAYS * DAY) }),
    getUnits(),
    getBoothTerm(),
  ]);
  const t = (text: string) => boothText(text, term);
  // * Las reservas que ocupan sus visitas son de su vivienda: con ellas ve el plazo de quienes siguen dentro.
  const inside = entries.filter((entry) => !entry.exitedAt);
  const reservations = await getParkingReservations({ unitId: unit.id, from: reservationsFromFor(inside, now) });
  return (
    <>
      {features.visitorsFrequent && (
        <Link
          href={FREQUENT_VISITORS_HREF}
          className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
        >
          <span>
            <span className="block font-semibold">Visitas frecuentes</span>
            <span className="block text-sm text-muted">
              {t(
                `Quién entra a ${unit.label} sin que la conserjería la anuncie (familia, trabajadora de casa particular).`,
              )}
            </span>
          </span>
          <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
        </Link>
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

async function StaffView({ now }: { now: Date }) {
  const [inside, today, units, features] = await Promise.all([
    getVisitorEntries({ open: true }),
    getVisitorEntries({ from: startOfLocalDay(now, site.timeZone) }),
    getUnits(),
    getEnabledFeatures(),
  ]);
  // * Libro de visitas frecuentes (aprobadas): el formulario avisa si quien llega entra sin anunciarse.
  const frequent = features.visitorsFrequent ? await getFrequentVisitors({ statuses: ["approved"] }) : [];
  /**
   * * El personal ve las reservas de todas las viviendas: qué estacionamiento está libre, cuántas
   * * tiene cada vivienda y el plazo de quienes siguen dentro (desde que entró el primero).
   */
  const reservations = await getParkingReservations({ from: reservationsFromFor(inside, now) });
  const left = today.filter((entry) => entry.exitedAt);
  const alerts = stayAlerts(inside, reservations, now);
  // * Conserje de turno: apagado, todo queda a nombre de Conserjería (lo registrado se conserva).
  const conciergeNames = features.conciergeShift ? await getConciergeNames() : undefined;

  return (
    <>
      <PageTools
        label="Herramientas de visitas"
        items={[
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
          }))}
          parkingOptions={visitorParkingOptions.map((option) => ({
            value: option,
            label: visitorParkingLabels[option],
          }))}
          spots={spotOptions(reservations, now, inside)}
          unitLoads={unitLoads(units, reservations, now)}
          maxPerUnit={site.parking.rules.maxActivePerUnit}
          idScan={features.visitorsIdScan}
          action={registerVisitorAction}
          findAction={findVisitorAction}
          phone={site.visitors.phone}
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
