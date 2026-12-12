import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { boothText } from "@/lib/booth-terms";
import { panelIds } from "@/lib/collapsible-panels";
import {
  getBoothTerm,
  getConciergeNames,
  getEnabledFeatures,
  getExpectedParcels,
  getParcelReminderDays,
  getParcels,
  getPeople,
  getUnits,
} from "@/lib/data";
import { localDate } from "@/lib/datetime";
import { PARCEL_HISTORY_HREF } from "@/lib/navigation";
import { currentExpected, MAX_REMINDER_DAYS, RECENT_PARCEL_DAYS, sortPendingParcels } from "@/lib/parcels";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules, type Session } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ExpectedParcelForm, ExpectedParcelList } from "@/components/parcels/ExpectedParcels";
import { ParcelForm } from "@/components/parcels/ParcelForm";
import { ParcelList } from "@/components/parcels/ParcelList";
import { ReminderDaysForm } from "@/components/parcels/ParcelPanels";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { Alert } from "@/components/ui/Alert";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { ChevronDownIcon, ClockIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  authorizeParcelAction,
  cancelExpectedParcelAction,
  closeParcelAction,
  correctParcelAction,
  deliverParcelAction,
  expectParcelAction,
  noteParcelAction,
  registerParcelAction,
  rejectParcelAction,
  setReminderDaysAction,
  unauthorizeParcelAction,
  uploadParcelPhotoAction,
} from "./actions";
import { expectedHint, expectedLabel, parcelItem, parcelPeople, parcelViewer } from "./view";

export const metadata: Metadata = {
  title: site.labels.parcels,
};

const DAY = 24 * 60 * 60_000;

/**
 * Encomiendas: la conserjería y la administración registran y entregan; cada vecino ve solo las suyas (nunca las del
 * resto de su casa: puede ser un regalo).
 */
export default function ParcelsPage() {
  if (!site.modules.parcels) notFound();
  return (
    <Container width="3xl" className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.parcels}</h1>
        <p className="mt-1 text-muted">Los paquetes que llegan al condominio y quién los retira.</p>
      </header>
      <Suspense fallback={<ParcelsSkeleton />}>
        <ParcelsContent />
      </Suspense>
    </Container>
  );
}

async function ParcelsContent() {
  const [session, modules, now] = await Promise.all([getSession(), getVisibleModules(), getNow()]);
  if (!modules.parcels)
    return (
      <Alert severity="info" role="status">
        {site.labels.parcels} está desactivado por la administración.
      </Alert>
    );
  const manager = can(session.resident.role, "parcels:manage");
  if (!manager && !session.unit) notFound();
  return (
    <>
      {manager && <StaffView session={session} now={now} />}
      {session.unit && <ResidentView session={session} now={now} />}
    </>
  );
}

async function StaffView({ session, now }: { session: Session; now: Date }) {
  const [pending, units, people, expected, reminderDays, features, term] = await Promise.all([
    getParcels({ viewer: parcelViewer(session), status: "pending" }),
    getUnits(),
    getPeople(),
    getExpectedParcels({}),
    getParcelReminderDays(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const conciergeNames = features.conciergeShift ? await getConciergeNames() : undefined;
  const unitOptions = units.map(({ id, label }) => ({ value: id, label }));
  const peopleOptions = parcelPeople(people);
  return (
    <>
      <PageTools
        label="Herramientas de encomiendas"
        items={[
          { href: PARCEL_HISTORY_HREF, label: "Historial de encomiendas", icon: <ClockIcon /> },
          // * Entregar es la mitad del trabajo: en el celular la lista queda bajo todo el formulario.
          { href: "#por-entregar", label: `Por entregar (${pending.length})`, icon: <ChevronDownIcon /> },
        ]}
      />
      <CollapsiblePanel id={panelIds.parcelEntry} title="Registrar encomienda" size="section">
        <ParcelForm
          units={unitOptions}
          people={peopleOptions}
          couriers={site.parcels.couriers}
          expected={currentExpected(expected, localDate(now, site.timeZone)).flatMap(
            (item) => expectedHint(item, people, now) ?? [],
          )}
          photoRules={site.parcels}
          registerAction={registerParcelAction}
          uploadAction={uploadParcelPhotoAction}
        />
      </CollapsiblePanel>

      <section aria-labelledby="por-entregar" className="space-y-3">
        <h2 id="por-entregar" className="scroll-mt-24 text-lg font-semibold">
          Por entregar <span className="font-normal text-muted">({pending.length})</span>
        </h2>
        <ParcelList
          items={sortPendingParcels(pending, now, reminderDays).map((parcel) =>
            parcelItem(parcel, { units, now, reminderDays, people, conciergeNames, term }),
          )}
          emptyText="No hay encomiendas por entregar"
          searchLabel="Buscar por casa, nombre o empresa"
          staff={{
            units: unitOptions,
            people: peopleOptions,
            deliver: deliverParcelAction,
            correct: correctParcelAction,
            close: closeParcelAction,
            note: noteParcelAction,
          }}
        />
      </section>

      {can(session.resident.role, "parcels:settings") && (
        <section aria-labelledby="recordatorio" className="space-y-3">
          <h2 id="recordatorio" className="text-lg font-semibold">
            Recordatorio
          </h2>
          <p className="text-sm text-muted">
            Pasados estos días sin retirarla, el destinatario recibe un recordatorio en la app (una vez) y la encomienda
            se marca atrasada. Una refrigerada se recuerda al día siguiente.
          </p>
          <ReminderDaysForm days={reminderDays} max={MAX_REMINDER_DAYS} action={setReminderDaysAction} />
        </section>
      )}
    </>
  );
}

async function ResidentView({ session, now }: { session: Session; now: Date }) {
  const { resident, units: ownUnits } = session;
  const [parcels, expected, units, reminderDays, term] = await Promise.all([
    getParcels({ viewer: parcelViewer(session), own: true }),
    getExpectedParcels({ personId: resident.id }),
    getUnits(),
    getParcelReminderDays(),
    getBoothTerm(),
  ]);
  const today = localDate(now, site.timeZone);
  const items = (list: typeof parcels) =>
    list.map((parcel) => parcelItem(parcel, { units, now, reminderDays, showUnit: ownUnits.length > 1 }));
  const recentFrom = now.getTime() - RECENT_PARCEL_DAYS * DAY;
  const pending = parcels.filter((parcel) => parcel.status === "pending");
  const recent = parcels.filter(
    (parcel) =>
      parcel.status !== "pending" &&
      new Date(parcel.deliveredAt ?? parcel.closedAt ?? parcel.receivedAt).getTime() >= recentFrom,
  );
  const waiting = currentExpected(expected, today);
  return (
    <>
      <section aria-labelledby="por-retirar" className="space-y-3">
        <h2 id="por-retirar" className="text-lg font-semibold">
          Por retirar {pending.length > 0 && <span className="font-normal text-muted">({pending.length})</span>}
        </h2>
        <ParcelList
          items={items(pending)}
          emptyText="No tienes encomiendas por retirar"
          emptyHint={boothText("Cuando llegue una a tu nombre, la conserjería la registra y te avisamos.", term)}
          owner={{ reject: rejectParcelAction, authorize: authorizeParcelAction, unauthorize: unauthorizeParcelAction }}
          term={term}
        />
        <p className="text-sm text-muted">
          Solo tú ves las que vienen a tu nombre: el resto de tu casa no recibe el aviso.
        </p>
      </section>

      <div className="space-y-3">
        {waiting.length > 0 && (
          <section aria-labelledby="esperadas" className="space-y-3">
            <h2 id="esperadas" className="text-lg font-semibold">
              Las que esperas
            </h2>
            <ExpectedParcelList
              items={waiting.map((item) => ({ id: item.id, label: expectedLabel(item, now) }))}
              removeAction={cancelExpectedParcelAction}
            />
          </section>
        )}
        <AddDisclosure id="anunciar-encomienda" label="Avisar que espero una">
          <p className="text-sm text-muted">
            {boothText(
              "La conserjería lo ve al recibirla y la registra a tu nombre. Nadie más de tu casa lo ve.",
              term,
            )}
          </p>
          <ExpectedParcelForm couriers={site.parcels.couriers} today={today} action={expectParcelAction} />
        </AddDisclosure>
      </div>

      {recent.length > 0 && (
        <section aria-labelledby="retiradas" className="space-y-3">
          <h2 id="retiradas" className="text-lg font-semibold">
            Últimos {RECENT_PARCEL_DAYS} días
          </h2>
          <ParcelList items={items(recent)} emptyText="" term={term} />
        </section>
      )}
    </>
  );
}

function ParcelsSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={3} />
      </SkeletonSection>
      <SkeletonSection card>
        <SkeletonForm fields={3} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
