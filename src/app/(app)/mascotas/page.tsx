import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getLostPets, getPets, getUnits } from "@/lib/data";
import { censusSummary, sortPets } from "@/lib/pets";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules, type Session } from "@/lib/session";
import type { Unit } from "@/types/content";
import { Container } from "@/components/layout/Container";
import { LostPetNotice } from "@/components/pets/LostPetNotice";
import { PetCard } from "@/components/pets/PetCard";
import { PetCensus } from "@/components/pets/PetCensus";
import { PetForm } from "@/components/pets/PetForm";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { PawIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { createPetAction, uploadPetPhotoAction } from "./actions";
import { PETS_HREF, lostPetItem, petCardItem, petCensusItem, petViewer, registrableUnits, unitLabelOf } from "./view";

export const metadata: Metadata = {
  title: site.labels.pets,
};

/**
 * Mascotas: cada vivienda ve y registra las suyas; la conserjería, el comité y la administración ven el censo
 * completo; y todo el condominio, las perdidas.
 */
export default function PetsPage() {
  if (!site.modules.pets) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.pets}</h1>
        <p className="mt-1 text-muted">Censo de las mascotas del condominio, para reconocerlas y encontrarlas.</p>
      </header>
      <Suspense fallback={<PetsSkeleton />}>
        <PetsContent />
      </Suspense>
    </Container>
  );
}

async function PetsContent() {
  const [session, modules] = await Promise.all([getSession(), getVisibleModules()]);
  if (!modules.pets)
    return (
      <Alert severity="info" role="status">
        {site.labels.pets} está desactivado por la administración.
      </Alert>
    );
  const [units, lost, now] = await Promise.all([getUnits(), getLostPets(), getNow()]);
  const viewAll = can(session.resident.role, "pets:view-all");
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
      {session.unit && <UnitPets session={session} unit={session.unit} units={units} now={now} />}
      {viewAll && <Census session={session} units={units} now={now} />}
    </>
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
async function Census({ session, units, now }: { session: Session; units: Unit[]; now: Date }) {
  const pets = sortPets(await getPets({}), (pet) => unitLabelOf(units, pet.unitId));
  const manageAny = can(session.resident.role, "pets:manage-any");
  const summary = censusSummary(pets);
  return (
    <section aria-labelledby="censo" className="space-y-3">
      <h2 id="censo" className="text-lg font-semibold">
        Censo del condominio
      </h2>
      {summary && <p className="text-sm text-muted">{summary}</p>}
      <PetCensus items={pets.map((pet) => petCensusItem(pet, units, now))} />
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
