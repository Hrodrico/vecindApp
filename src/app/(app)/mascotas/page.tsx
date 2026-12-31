import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModuleOff } from "@/app/(app)/ModuleOff";
import { site } from "@/lib/site";
import {
  getBoothPhone,
  getBoothTerm,
  getLostPets,
  getLivingPeople,
  getPetNotices,
  getPetRemovals,
  getPetReports,
  getPets,
  getRecentPetReports,
  getUnits,
} from "@/lib/data";
import { boothText } from "@/lib/booth-terms";
import { telHref } from "@/lib/contact";
import { PET_NOTICE_DISCRETION } from "@/lib/pet-notices";
import { censusSummary, sortPets } from "@/lib/pets";
import { moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules, type Session } from "@/lib/session";
import type { Unit } from "@/types/content";
import { Container } from "@/components/layout/Container";
import { LostPetNotice } from "@/components/pets/LostPetNotice";
import { PetCard } from "@/components/pets/PetCard";
import { PetCensus, type Kind } from "@/components/pets/PetCensus";
import { PetForm } from "@/components/pets/PetForm";
import { PetNoticeCard } from "@/components/pets/PetNoticeCard";
import { PetReminderForm } from "@/components/pets/PetReminderForm";
import { PetReportCard } from "@/components/pets/PetReportCard";
import { PetReportForm } from "@/components/pets/PetReportForm";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { EmptyState } from "@/components/ui/EmptyState";
import { PawIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  answerPetNoticeAction,
  closePetNoticeAction,
  closePetReportAction,
  createPetAction,
  reportPetAction,
  sendPetReminderAction,
  uploadPetPhotoAction,
} from "./actions";
import {
  PETS_HREF,
  lostPetItem,
  petCardItem,
  petCensusItem,
  petNoticeItem,
  petRemovalItem,
  petReportItem,
  petViewer,
  registrableUnits,
  unitLabelOf,
} from "./view";

export const metadata: Metadata = {
  title: site.labels.pets,
};

/**
 * Mascotas: cada vivienda ve y registra las suyas; la conserjería, el comité y la administración ven el censo
 * completo; y todo el condominio, las perdidas.
 */
export default function PetsPage({ searchParams }: PageProps<"/mascotas">) {
  if (!site.modules.pets) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.pets}</h1>
        <p className="mt-1 text-muted">Censo de las mascotas del condominio, para reconocerlas y encontrarlas.</p>
      </header>
      <Suspense fallback={<PetsSkeleton />}>
        <PetsContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function PetsContent({ searchParams }: Pick<PageProps<"/mascotas">, "searchParams">) {
  const [session, modules, query] = await Promise.all([getSession(), getVisibleModules(), searchParams]);
  if (!modules.pets)
    return (
      <ModuleOff resident={session.resident}>{site.labels.pets} está desactivado por la administración.</ModuleOff>
    );
  const [units, lost, now] = await Promise.all([getUnits(), getLostPets(), getNow()]);
  const viewAll = can(session.resident, "pets:view-all");
  // * Las de la propia vivienda ya salen en su lista; el censo las muestra todas primero.
  const otherLost = lost.filter((pet) => pet.unitId !== session.unit?.id);

  return (
    <>
      {!viewAll && otherLost.length > 0 && (
        <section aria-labelledby="perdidas" className="space-y-3">
          <h2 id="perdidas" className="text-lg font-semibold">
            Perdidas ahora
          </h2>
          {otherLost.map((pet) => (
            <LostPetNotice key={pet.id} pet={lostPetItem(pet, units, now)} />
          ))}
        </section>
      )}
      {session.unit && <ReportPet open={query.avisar === "1"} />}
      {session.unit && <UnitPets session={session} unit={session.unit} units={units} now={now} />}
      {viewAll && <Census session={session} units={units} now={now} kind={kindFrom(query.tipo)} />}
    </>
  );
}

const kindFrom = (value: string | string[] | undefined): Kind =>
  value === "dog" || value === "cat" || value === "rest" ? value : "all";

/** "Vi una mascota suelta": cualquier residente le avisa a la caseta, sin ver el censo ni que se sepa quién fue. */
async function ReportPet({ open }: { open: boolean }) {
  const [recent, term, phone] = await Promise.all([getRecentPetReports(), getBoothTerm(), getBoothPhone()]);
  return (
    <AddDisclosure id="avisar-mascota" label="Vi una mascota suelta" defaultOpen={open}>
      <PetReportForm
        action={reportPetAction}
        recent={recent}
        boothLabel={boothText("la conserjería", term)}
        boothTelHref={phone ? telHref(phone) : undefined}
        rules={formRules}
      />
    </AddDisclosure>
  );
}

const formRules = { ...site.pets, maxPhotos: site.pets.maxPhotosPerPet };

/** Las de la vivienda activa: los titulares las registran; el resto de la vivienda las ve. */
async function UnitPets({ session, unit, units, now }: { session: Session; unit: Unit; units: Unit[]; now: Date }) {
  const pets = sortPets(await getPets({ unitId: unit.id }));
  const registrable = registrableUnits(petViewer(session), [unit], false);

  return (
    <section aria-labelledby="mascotas-vivienda" className="space-y-3">
      <h2 id="mascotas-vivienda" className="text-lg font-semibold">
        De {unit.label} {pets.length > 0 && <span className="font-normal text-muted">({pets.length})</span>}
      </h2>
      {pets.length ? (
        <ul aria-label={`Mascotas de ${unit.label}`} className="grid gap-3 sm:grid-cols-2">
          {pets.map((pet) => (
            <li key={pet.id}>
              <PetCard pet={petCardItem(pet, units, now)} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState size="compact" icon={<PawIcon />} title="Tu vivienda aún no tiene mascotas en el censo" />
      )}
      {registrable.length ? (
        <AddDisclosure id="agregar-mascota" label="Agregar mascota" defaultOpen={!pets.length}>
          <PetForm
            units={registrable.map((u) => ({ value: u.id, label: u.label }))}
            rules={formRules}
            saveAction={createPetAction}
            uploadAction={uploadPetPhotoAction}
            detailBase={PETS_HREF}
            now={now}
          />
        </AddDisclosure>
      ) : (
        <p className="text-sm text-muted">
          Las mascotas las registran el propietario, su cónyuge o el arrendatario de la vivienda.
        </p>
      )}
    </section>
  );
}

/** Censo de todo el condominio, con buscador; la administración también registra por cualquier vivienda. */
type CensusProps = { session: Session; units: Unit[]; now: Date; kind: Kind };

async function Census({ session, units, now, kind }: CensusProps) {
  const manageAny = can(session.resident, "pets:manage-any");
  const [all, notices, term, modules, reports, removals] = await Promise.all([
    getPets({}),
    getPetNotices({ open: true }),
    getBoothTerm(),
    getVisibleModules(),
    can(session.resident, "pets:report-any") ? getPetReports() : [],
    manageAny ? getPetRemovals({ open: true }) : [],
  ]);
  const logbookHref = modules.logbook && can(session.resident, "logbook:write") ? moduleHrefs.logbook : undefined;
  const noticed = new Set(notices.map((notice) => notice.petId));
  const pets = sortPets(
    all,
    (pet) => unitLabelOf(units, pet.unitId),
    (pet) => noticed.has(pet.id),
  );
  const people = notices.length && can(session.resident, "pets:contact") ? await getLivingPeople() : [];
  const openNotices = notices.flatMap((notice) => {
    const pet = all.find((item) => item.id === notice.petId);
    if (!pet) return [];
    const livesThere = session.units.some((unit) => unit.id === pet.unitId);
    return [petNoticeItem(notice, pet, { units, now, term, livesThere, staff: { people } })];
  });
  const summary = censusSummary(pets);
  return (
    <>
      {removals.length > 0 && (
        <section aria-labelledby="solicitudes-baja" className="space-y-3">
          <h2 id="solicitudes-baja" className="text-lg font-semibold">
            Solicitudes de baja <span className="font-normal text-muted">({removals.length})</span>
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {removals.flatMap((request) => {
              const pet = all.find((item) => item.id === request.petId);
              if (!pet) return [];
              const { reason, note, detail } = petRemovalItem(request, now);
              return (
                <li key={request.id} className="space-y-2">
                  <PetCard pet={petCardItem(pet, units, now, true)} />
                  <div className="px-3 text-sm">
                    <p className="break-words">
                      {reason}
                      {note && `: ${note}`}
                    </p>
                    <p className="text-muted">{detail}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted">Abre su ficha para responder.</p>
        </section>
      )}
      {reports.length > 0 && (
        <section aria-labelledby="avisos-vecinos" className="space-y-3">
          <h2 id="avisos-vecinos" className="text-lg font-semibold">
            Avisos de residentes <span className="font-normal text-muted">({reports.length})</span>
          </h2>
          <p className="text-sm text-muted">
            Búscala en el censo y, si hay seguridad de cuál es, avisa a su casa desde la ficha.{" "}
            {boothText(PET_NOTICE_DISCRETION, term)}
          </p>
          {reports.map((report) => (
            <PetReportCard
              key={report.id}
              report={petReportItem(report, now)}
              logbookHref={logbookHref}
              closeAction={closePetReportAction}
            />
          ))}
        </section>
      )}
      {openNotices.length > 0 && (
        <section aria-labelledby="avisos-casa" className="space-y-3">
          <h2 id="avisos-casa" className="text-lg font-semibold">
            Avisos a responsables <span className="font-normal text-muted">({openNotices.length})</span>
          </h2>
          {openNotices.map((notice) => (
            <PetNoticeCard
              key={notice.id}
              notice={notice}
              answerAction={answerPetNoticeAction}
              closeAction={closePetNoticeAction}
              headingLevel={3}
            />
          ))}
        </section>
      )}
      <section aria-labelledby="censo" className="space-y-3">
        <h2 id="censo" className="text-lg font-semibold">
          Censo del condominio
        </h2>
        {summary && <p className="text-sm text-muted">{summary}</p>}
        <PetCensus
          key={kind}
          initialKind={kind}
          items={pets.map((pet) => petCensusItem(pet, units, now, noticed.has(pet.id)))}
        />
        {logbookHref && (
          <p className="text-sm">
            ¿No está en el censo o no hay seguridad de cuál es?{" "}
            <Link href={logbookHref} className="font-semibold text-primary underline">
              Anótalo en el libro de novedades
            </Link>
          </p>
        )}
        {manageAny && (
          <AddDisclosure id="recordatorio-mascotas" label="Recordatorio general por fecas">
            <PetReminderForm action={sendPetReminderAction} />
          </AddDisclosure>
        )}
        {manageAny && !session.unit && (
          <AddDisclosure id="agregar-mascota" label="Agregar mascota">
            <PetForm
              units={units.map((u) => ({ value: u.id, label: u.label }))}
              rules={formRules}
              saveAction={createPetAction}
              uploadAction={uploadPetPhotoAction}
              detailBase={PETS_HREF}
              now={now}
            />
          </AddDisclosure>
        )}
      </section>
    </>
  );
}

function PetsSkeleton() {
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
