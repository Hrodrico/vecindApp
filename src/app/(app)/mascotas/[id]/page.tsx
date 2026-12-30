import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  getBoothTerm,
  getLivingPeople,
  getPet,
  getPetNotices,
  getPetRemovals,
  getPetReports,
  getUnits,
} from "@/lib/data";
import { formatMoment } from "@/lib/datetime";
import { moduleHrefs } from "@/lib/navigation";
import { petRemovalMode } from "@/lib/pet-removals";
import { petReportSpeciesOf } from "@/lib/pet-reports";
import { petNoticeOutcomeLabels, petNoticeReasons } from "@/lib/pet-notices";
import { boothText } from "@/lib/booth-terms";
import { can } from "@/lib/roles";
import { petAccess, petSummary } from "@/lib/pets";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import { LostPetForm } from "@/components/pets/LostPetForm";
import { LostPetNotice } from "@/components/pets/LostPetNotice";
import { PetNoticeCard } from "@/components/pets/PetNoticeCard";
import { PetNoticeForm } from "@/components/pets/PetNoticeForm";
import { PetRemovalForm } from "@/components/pets/PetRemovalForm";
import { PetRemovalReview } from "@/components/pets/PetRemovalReview";
import { ActionForm } from "@/components/ui/ActionForm";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import {
  answerPetNoticeAction,
  closePetNoticeAction,
  deactivatePetAction,
  markPetFoundAction,
  reportLostPetAction,
  requestPetRemovalAction,
  reviewPetRemovalAction,
  sendPetNoticeAction,
  setPetManagedAction,
} from "../actions";
import {
  PETS_HREF,
  lostPetItem,
  petDetails,
  petEditHref,
  petImages,
  petNoticeItem,
  petRemovalItem,
  petReportItem,
  petViewer,
  unitLabelOf,
} from "../view";

// * Sin el nombre de la mascota: el metadato se genera sin sesión y la ficha es privada.
export const metadata: Metadata = {
  title: site.labels.pets,
};

/**
 * ! Con Cache Components, una ruta dinámica necesita al menos un parámetro conocido para prerenderizar su
 * ! esqueleto. Las fichas son privadas y se leen con la sesión en streaming: este id no existe.
 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Ficha de una mascota: fotos, datos y, si está perdida, a quién avisar. */
export default function PetPage({ params }: PageProps<"/mascotas/[id]">) {
  if (!site.modules.pets) notFound();
  return (
    <Container width="3xl" className="space-y-4 py-6 lg:py-10">
      <BackLink href={PETS_HREF} to={site.labels.pets} />
      <Suspense fallback={<PetSkeleton />}>
        <PetContent params={params} />
      </Suspense>
    </Container>
  );
}

async function PetContent({ params }: Pick<PageProps<"/mascotas/[id]">, "params">) {
  const [{ id }, session, now, modules] = await Promise.all([params, getSession(), getNow(), getVisibleModules()]);
  if (!modules.pets) notFound();
  const [pet, units] = await Promise.all([getPet(id), getUnits()]);
  if (!pet) notFound();
  const access = petAccess(petViewer(session), pet);
  if (!access.view) notFound();
  const livesThere = session.units.some((unit) => unit.id === pet.unitId);

  const { resident } = session;
  const sendsNotices = can(resident, "pets:report-any");
  const manageAny = can(resident, "pets:manage-any");
  const removal = petRemovalMode(petViewer(session), pet);
  const [notices, term, reports, removals] = await Promise.all([
    livesThere || sendsNotices ? getPetNotices({ petId: pet.id }) : [],
    getBoothTerm(),
    sendsNotices && !livesThere ? getPetReports() : [],
    access.manage && pet.managed ? getPetRemovals({ petId: pet.id }) : [],
  ]);
  const notice = notices.find((item) => !item.closedAt);
  // * Lo último que se pidió: esperando respuesta, o que no se autorizó.
  const [lastRemoval] = removals;
  const openRemoval = pet.active && lastRemoval && !lastRemoval.closedAt ? lastRemoval : undefined;
  // * Los anteriores, solo la administración: para hablar con el dueño con fechas, sin marcar a nadie en la caseta.
  const pastNotices = manageAny ? notices.filter((item) => item.closedAt) : [];
  const people = notice && can(resident, "pets:contact") ? await getLivingPeople() : [];

  const actions: MenuAction[] = [];
  if (access.manage && pet.active)
    actions.push({ id: "editar", label: "Editar datos y fotos", href: petEditHref(pet.id) });
  // * A la propia casa no se le avisa: lo hace otra persona del personal.
  if (sendsNotices && !livesThere && pet.active)
    actions.push({
      id: "avisar-casa",
      label: "Avisar al responsable",
      panel: (
        <PetNoticeForm
          petId={pet.id}
          name={pet.name}
          species={pet.species}
          replaces={Boolean(notice)}
          reports={reports
            .filter((report) => report.species === petReportSpeciesOf(pet.species))
            .map((report) => petReportItem(report, now))
            .map(({ id: value, title, place, since }) => ({ value, label: `${title}, ${since}. ${place}` }))}
          term={term}
          logbookHref={modules.logbook && can(resident, "logbook:write") ? moduleHrefs.logbook : undefined}
          action={sendPetNoticeAction}
        />
      ),
    });
  if (access.report)
    actions.push({
      // * Otro id al cambiar de estado: con el éxito, el panel abierto se cierra.
      id: pet.lostAt ? "actualizar-aviso" : "perdida",
      label: pet.lostAt ? "Actualizar el aviso al condominio" : "Avisar al condominio que se perdió",
      panel: (
        <LostPetForm
          petId={pet.id}
          name={pet.name}
          note={pet.lostAt ? (pet.lostNote ?? "") : undefined}
          suggestedNote={notice?.reason === "loose" ? notice.note : undefined}
          sharesContact={livesThere}
          action={reportLostPetAction}
        />
      ),
    });
  // * Con una solicitud abierta se responde en su tarjeta.
  if (manageAny && !livesThere && pet.active && !openRemoval)
    actions.push({
      id: pet.managed ? "no-exigir" : "exigir",
      label: pet.managed ? "Permitir que la casa la dé de baja" : "Exigir mi autorización para la baja",
      panel: (
        <ConfirmForm
          action={setPetManagedAction}
          fields={{ petId: pet.id, managed: String(!pet.managed) }}
          severity={pet.managed ? "warning" : "info"}
          title={
            pet.managed
              ? `¿Permitir que la casa dé de baja a ${pet.name}?`
              : `¿Exigir tu autorización para dar de baja a ${pet.name}?`
          }
          text={
            pet.managed
              ? "Los titulares de la casa podrán darla de baja sin pedirte permiso."
              : "Los titulares de la casa tendrán que pedirte la baja, y les avisamos. Ej: no se hacen cargo de ella."
          }
          button={pet.managed ? "Sí, permitir" : "Sí, exigir"}
        />
      ),
    });
  if (removal === "request" && !openRemoval)
    actions.push({
      id: "pedir-baja",
      label: "Pedir la baja",
      panel: <PetRemovalForm petId={pet.id} name={pet.name} action={requestPetRemovalAction} />,
    });
  if (removal === "direct" && !openRemoval)
    actions.push({
      id: "baja",
      label: "Dar de baja",
      destructive: true,
      panel: (
        <ConfirmForm
          action={deactivatePetAction}
          fields={{ petId: pet.id }}
          title={`¿Dar de baja a ${pet.name}?`}
          text="Sale del censo (ej: murió o ya no vive aquí). Su ficha y sus fotos se borran pasado el plazo de conservación."
          button="Dar de baja"
        />
      ),
    });

  return (
    <article aria-labelledby="mascota" className="relative space-y-5">
      <header className="space-y-1 pr-12">
        <div className="flex flex-wrap items-center gap-2">
          <h1 id="mascota" className="text-2xl font-bold tracking-tight lg:text-3xl">
            {pet.name}
          </h1>
          {pet.lostAt && (
            <span className="rounded-full bg-danger px-2.5 py-0.5 text-sm font-semibold text-danger-foreground">
              Perdida
            </span>
          )}
        </div>
        <p className="text-muted">
          {petSummary(pet, now)} · {unitLabelOf(units, pet.unitId)}
        </p>
      </header>
      <ActionMenu label={`Opciones de ${pet.name}`} actions={actions} className="absolute top-0 right-0" />

      {!pet.active && (
        <Alert severity="info" role="status">
          {pet.name} fue dada de baja: ya no está en el censo.
        </Alert>
      )}

      {pet.managed && access.manage && pet.active && !openRemoval && (
        <Alert severity="info">
          <p>
            {manageAny
              ? "Si su casa quiere darla de baja, tiene que pedírtelo."
              : `La baja de ${pet.name} la autoriza la administración: pídela en los tres puntos (⋮).`}
          </p>
          {lastRemoval?.outcome === "rejected" && (
            <p className="mt-1 break-words">
              <span className="font-semibold">No se autorizó la última solicitud:</span> {lastRemoval.reply}
            </p>
          )}
        </Alert>
      )}

      {openRemoval &&
        (manageAny ? (
          <PetRemovalReview
            name={pet.name}
            request={petRemovalItem(openRemoval, now)}
            action={reviewPetRemovalAction}
          />
        ) : (
          <Alert severity="info">
            {openRemoval.requestedBy} pidió la baja de {pet.name}. La administración la está revisando.
          </Alert>
        ))}

      {notice && (
        <PetNoticeCard
          notice={petNoticeItem(notice, pet, {
            units,
            now,
            term,
            livesThere,
            staff: sendsNotices ? { people } : undefined,
            linked: false,
          })}
          answerAction={answerPetNoticeAction}
          closeAction={closePetNoticeAction}
        />
      )}

      {pet.lostAt && (
        <div className="space-y-3">
          <LostPetNotice pet={lostPetItem(pet, units, now)} />
          {access.report && (
            <ActionForm action={markPetFoundAction}>
              <input type="hidden" name="petId" value={pet.id} />
              <button type="submit" className={`${buttonClass("primary")} w-full sm:w-auto`}>
                Marcar como encontrada
              </button>
            </ActionForm>
          )}
        </div>
      )}

      {pet.photos.length > 0 && <ImageGallery images={petImages(pet)} label={`Fotos de ${pet.name}`} />}

      {/* * Dos columnas en el celular y cuatro en computador: se ven todos los datos sin bajar. */}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl border border-border p-4 sm:grid-cols-4">
        {petDetails(pet, now).map((item) => (
          <div
            key={item.label}
            className={`min-w-0 break-words ${item.wide === "always" ? "col-span-2" : item.wide === "mobile" ? "col-span-2 sm:col-span-1" : ""}`}
          >
            <dt className="text-sm font-semibold">{item.label}</dt>
            <dd className={item.label === "Chip" ? "font-mono" : undefined}>{item.value}</dd>
          </div>
        ))}
      </dl>

      {pastNotices.length > 0 && (
        <section aria-labelledby="avisos-anteriores" className="space-y-2">
          <h2 id="avisos-anteriores" className="font-semibold">
            Avisos anteriores a la casa <span className="font-normal text-muted">({pastNotices.length})</span>
          </h2>
          <p className="text-sm text-muted">Solo los ve la administración.</p>
          <ul className="divide-y divide-border rounded-2xl border border-border px-4">
            {pastNotices.map((item) => (
              <li key={item.id} className="py-3 text-sm break-words">
                <p className="font-semibold">{boothText(petNoticeReasons[item.reason].label, term)}</p>
                {item.note && <p>{item.note}</p>}
                <p className="text-muted">
                  {formatMoment(new Date(item.createdAt), now, site.locale, site.timeZone)}
                  {item.outcome && ` · ${petNoticeOutcomeLabels[item.outcome]}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function PetSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="aspect-video w-full rounded-2xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
    </SkeletonPage>
  );
}
