import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getPet, getUnits } from "@/lib/data";
import { petHref } from "@/lib/navigation";
import { nextPetPhotoSlot, petAccess } from "@/lib/pets";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { PetForm } from "@/components/pets/PetForm";
import { PetPhotoList } from "@/components/pets/PetPhotoList";
import { AddPhotosForm } from "@/components/ui/AddPhotosForm";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { deletePetPhotoAction, updatePetAction, uploadPetPhotoAction } from "../../actions";
import { PETS_HREF, petFormFields, petImages, petViewer, unitLabelOf } from "../../view";

export const metadata: Metadata = {
  title: `Editar mascota · ${site.labels.pets}`,
};

// * Ver generateStaticParams en la ficha: un id de marcador para prerenderizar el esqueleto.
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Editar la ficha y sus fotos: los titulares de la vivienda y la administración. */
export default function EditPetPage({ params }: PageProps<"/mascotas/[id]/editar">) {
  if (!site.modules.pets) notFound();
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <Suspense fallback={<EditSkeleton />}>
        <EditContent params={params} />
      </Suspense>
    </Container>
  );
}

async function EditContent({ params }: Pick<PageProps<"/mascotas/[id]/editar">, "params">) {
  const [{ id }, session, now, modules] = await Promise.all([params, getSession(), getNow(), getVisibleModules()]);
  if (!modules.pets) notFound();
  const [pet, units] = await Promise.all([getPet(id), getUnits()]);
  if (!pet || !pet.active || !petAccess(petViewer(session), pet).manage) notFound();
  const unitLabel = unitLabelOf(units, pet.unitId);
  const max = site.pets.maxPhotosPerPet;
  const free = nextPetPhotoSlot(pet.photos, max) !== undefined;
  // * La vivienda no cambia al editar: la acción recibe el id fijo.
  const editAction = updatePetAction.bind(null, pet.id);

  return (
    <>
      <header>
        <BackLink href={petHref(pet.id)} to={pet.name} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Editar a {pet.name}</h1>
        <p className="mt-1 text-muted">{unitLabel}</p>
      </header>

      <section aria-labelledby="fotos" className="space-y-3">
        <h2 id="fotos" className="text-lg font-semibold">
          {max > 1 ? "Fotos" : "Foto"}{" "}
          {max > 1 && (
            <span className="font-normal text-muted">
              ({pet.photos.length} de {max})
            </span>
          )}
        </h2>
        <PetPhotoList
          petId={pet.id}
          photos={petImages(pet).map(({ id: photoId, thumbSrc, alt }) => ({ id: photoId, thumbSrc, alt }))}
          removeAction={deletePetPhotoAction}
        />
        {free ? (
          <AddPhotosForm
            fields={{ petId: pet.id }}
            remaining={max - pet.photos.length}
            rules={site.pets}
            target="esta mascota"
            action={uploadPetPhotoAction}
          />
        ) : max === 1 && pet.photos[0] ? (
          <>
            <p className="text-sm text-muted">Para cambiarla, elige una nueva: reemplaza a la actual.</p>
            <AddPhotosForm
              fields={{ petId: pet.id, replace: pet.photos[0].id }}
              remaining={1}
              rules={site.pets}
              target="esta mascota"
              action={uploadPetPhotoAction}
            />
          </>
        ) : (
          <p className="text-sm text-muted">Para cambiar una foto, quita otra y agrega la nueva.</p>
        )}
      </section>

      <section aria-labelledby="datos" className="space-y-3">
        <h2 id="datos" className="text-lg font-semibold">
          Datos
        </h2>
        <PetForm
          units={[{ value: pet.unitId, label: unitLabel }]}
          initial={petFormFields(pet)}
          rules={{ ...site.pets, maxPhotos: max }}
          saveAction={editAction}
          detailBase={PETS_HREF}
          now={now}
          cancel={
            <Link href={petHref(pet.id)} className={`${buttonClass("secondary")} w-full sm:w-auto`}>
              Cancelar
            </Link>
          }
        />
      </section>
    </>
  );
}

function EditSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={5} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
