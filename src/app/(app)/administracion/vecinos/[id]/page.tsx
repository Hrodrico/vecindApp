import { RentalStatus } from "@/components/residents/RentalStatus";
import { ExteriorChip } from "@/components/residents/ExteriorChip";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getBlockedPeople,
  getFrequentVisitors,
  getPeople,
  getPets,
  getSecureLogins,
  getUnits,
  getVehicles,
} from "@/lib/data";
import { frequentVisitorName, movableFrequentVisitors } from "@/lib/frequent-visitors";
import { petSpeciesLabel } from "@/lib/pets";
import { formatPlate } from "@/lib/plate";
import {
  canBlock,
  canResetSecureLogin,
  householdLeaving,
  householdText,
  livesInUnit,
  neighborUnits,
  peopleWithoutUnit,
  secureLoginText,
} from "@/lib/residents";
import { site } from "@/lib/site";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { AssignPersonForm } from "@/components/residents/AssignPersonForm";
import { PersonForm } from "@/components/residents/PersonForm";
import { UnitPersonCard } from "@/components/residents/UnitPersonCard";
import { VehicleList } from "@/components/residents/VehicleList";
import { Skeleton, SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import {
  addVehicleAction,
  assignUnitAction,
  deleteVehicleAction,
  movePersonAction,
  removeFromUnitAction,
  savePersonAction,
  setPersonActiveAction,
  setPersonBlockedAction,
  setUnitExteriorAction,
  setUnitRentedAction,
} from "../actions";
import { resetSecureLoginAction } from "../../secure-login-actions";
import { moveOptions, NEIGHBORS_HREF, relationOptions, roleOptions, unitPersonItem } from "../view";
import { BackLink } from "@/components/ui/BackLink";
import { ActionForm } from "@/components/ui/ActionForm";
import { buttonClass } from "@/components/ui/button-styles";
import { Alert } from "@/components/ui/Alert";
import { shortName } from "@/lib/wall";

// * Sin el nombre de la vivienda: el metadato se genera sin sesión.
export const metadata: Metadata = {
  title: "Vivienda",
};

/**
 * ! Con Cache Components, una ruta dinámica necesita al menos un parámetro conocido para prerenderizar
 * ! su esqueleto. Las viviendas se leen con la sesión: este id de marcador no existe y responde "no encontrada".
 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Una vivienda: sus personas (editar, mudar, quitar, dar de baja), agregar a alguien y sus patentes. */
export default function NeighborUnitPage({ params }: PageProps<"/administracion/vecinos/[id]">) {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <BackLink href={NEIGHBORS_HREF} to="Vecinos" />
      <Suspense fallback={<UnitSkeleton />}>
        <UnitContent params={params} />
      </Suspense>
    </Container>
  );
}

async function UnitContent({ params }: Pick<PageProps<"/administracion/vecinos/[id]">, "params">) {
  const [{ id }, { resident }] = await Promise.all([params, getSession()]);
  if (!can(resident, "residents:manage")) notFound();
  const [units, people, vehicles, secureLogins, blocked] = await Promise.all([
    getUnits(),
    getPeople(),
    getVehicles({ unitId: id }),
    getSecureLogins(),
    // * Solo el super administrador sabe quién está bloqueado (al resto le llega vacío).
    can(resident, "people:block") ? getBlockedPeople() : Promise.resolve<string[]>([]),
  ]);
  const unit = units.find((u) => u.id === id);
  if (!unit) notFound();
  const [neighbor] = neighborUnits([unit], people, vehicles);
  const plates = neighbor.vehicles.map((vehicle) => ({ value: vehicle.id, label: formatPlate(vehicle.plate) }));
  const withoutUnit = peopleWithoutUnit(people).map((person) => ({ value: person.id, label: person.name }));
  // * Aunque la sección esté apagada: quitar o mudar a alguien igual da de baja las que pidió.
  const [frequent, pets] = await Promise.all([
    getFrequentVisitors({ unitId: unit.id, statuses: ["pending", "approved"] }),
    getPets({ unitId: unit.id }),
  ]);
  const householdLabel = householdText(plates.length, pets.length);
  const living = neighbor.people.filter((person) => livesInUnit(person.relation, neighbor.rented));
  // * En una casa arrendada, el dueño ya está: quien llega es el arrendatario o, si ya vive uno, su familia.
  const newRelation = !neighbor.rented ? "owner" : living.some((p) => p.relation === "tenant") ? "other" : "tenant";

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{unit.label}</h1>
        {neighbor.rented && (
          <span className="rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-foreground">
            Arrendada
          </span>
        )}
        {unit.exterior && <ExteriorChip />}
      </header>

      <section aria-labelledby="personas" className="space-y-3">
        <h2 id="personas" className="text-lg font-semibold">
          Personas
        </h2>
        {neighbor.people.length ? (
          neighbor.people.map((person) => {
            const staying = neighbor.people.filter((p) => p.id !== person.id).map((p) => p.relation);
            const memberships = people.find((p) => p.id === person.id)?.memberships.map((m) => m.unitId) ?? [];
            return (
              <UnitPersonCard
                key={person.id}
                person={{
                  ...unitPersonItem(person, resident),
                  secureLogin: secureLogins[person.id] && secureLoginText(secureLogins[person.id]),
                  blocked: blocked.includes(person.id),
                  livesElsewhere: !livesInUnit(person.relation, neighbor.rented),
                }}
                unitId={unit.id}
                unitLabel={unit.label}
                roleOptions={roleOptions(resident, person.role)}
                relationOptions={relationOptions}
                moveOptions={moveOptions(units, memberships)}
                household={{
                  vehicles: plates,
                  pets: pets.map((pet) => ({
                    value: pet.id,
                    label: `${pet.name} (${petSpeciesLabel(pet).toLowerCase()})`,
                  })),
                  leaving: householdLeaving(person.relation, staying, neighbor.rented),
                }}
                frequentVisitors={movableFrequentVisitors(frequent, person.id, unit.id).map((visitor) => ({
                  value: visitor.id,
                  label: frequentVisitorName(visitor),
                }))}
                saveAction={savePersonAction}
                moveAction={movePersonAction}
                removeAction={removeFromUnitAction}
                setActiveAction={setPersonActiveAction}
                resetLoginAction={canResetSecureLogin(resident, person) ? resetSecureLoginAction : undefined}
                blockAction={canBlock(resident, person) ? setPersonBlockedAction : undefined}
              />
            );
          })
        ) : (
          <p className="text-sm text-muted">Nadie vive aquí según la app.</p>
        )}
      </section>

      <AddDisclosure id="agregar-persona" label="Agregar persona" defaultOpen={neighbor.people.length === 0}>
        {living.length > 0 && (
          <Alert severity="info">
            <p className="font-semibold">
              Aquí {living.length === 1 ? "vive" : "viven"}{" "}
              {new Intl.ListFormat(site.locale).format(living.map((person) => shortName(person.name)))}
            </p>
            {neighbor.rented ? (
              <p className="mt-0.5">
                Agrega solo a su familia. Si ya se fueron, primero dalos de baja o cámbialos de vivienda: si no, quien
                llega verá sus visitas, reservas y encomiendas.
              </p>
            ) : (
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>Si llega alguien de su familia, agrégalo.</li>
                <li>
                  Si la arriendan, agrega al arrendatario: el dueño sigue registrado
                  {householdLabel ? ` y sale lo suyo (${householdLabel}).` : "."}
                </li>
                <li>
                  Si la vendieron, primero da de baja a quienes se fueron: si no, quien llega verá sus visitas, reservas
                  y encomiendas.
                </li>
              </ul>
            )}
          </Alert>
        )}
        <PersonForm
          action={savePersonAction}
          extra={{ intent: "create", unitId: unit.id }}
          initial={{
            name: "",
            email: "",
            phone: "",
            rut: "",
            foreignDocument: "",
            role: "resident",
            relation: newRelation,
          }}
          roleOptions={roleOptions(resident)}
          relationOptions={relationOptions}
          submitLabel="Agregar persona"
          idPrefix="new-person"
        />
        {withoutUnit.length > 0 && (
          <div className="space-y-3 border-t border-border pt-4">
            <p className="text-sm text-muted">
              ¿Ya está en la app pero sin vivienda? Agrégalo sin volver a escribir sus datos.
            </p>
            <AssignPersonForm
              unitId={unit.id}
              people={withoutUnit}
              relationOptions={relationOptions}
              defaultRelation={newRelation}
              action={assignUnitAction}
            />
          </div>
        )}
      </AddDisclosure>

      <section aria-labelledby="patentes" className="space-y-3">
        <h2 id="patentes" className="text-lg font-semibold">
          Patentes
        </h2>
        <VehicleList
          unitId={unit.id}
          unitLabel={unit.label}
          plates={plates}
          addAction={addVehicleAction}
          deleteAction={deleteVehicleAction}
        />
      </section>

      <section aria-labelledby="arriendo" className="space-y-3">
        <h2 id="arriendo" className="text-lg font-semibold">
          Arriendo
        </h2>
        <RentalStatus
          unitId={unit.id}
          unitLabel={unit.label}
          rented={neighbor.rented}
          hasTenant={neighbor.people.some((person) => person.relation === "tenant")}
          things={householdLabel}
          family={neighbor.people.filter((person) => person.relation === "other").map((person) => person.name)}
          action={setUnitRentedAction}
        />
      </section>

      {/* * Se marca una vez: el censo de mascotas filtra por casas interiores (dan al pasaje) o exteriores. */}
      <section aria-labelledby="ubicacion" className="space-y-3">
        <h2 id="ubicacion" className="text-lg font-semibold">
          Ubicación
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4">
          <p>
            <span className="font-semibold">{unit.exterior ? "Exterior" : "Interior"}:</span>{" "}
            {unit.exterior ? "da a la calle." : "da al pasaje del condominio."}
          </p>
          <ActionForm action={setUnitExteriorAction}>
            <input type="hidden" name="unitId" value={unit.id} />
            <input type="hidden" name="exterior" value={String(!unit.exterior)} />
            <button type="submit" className={`${buttonClass("secondary", "sm")} w-full sm:w-auto`}>
              {unit.exterior ? "Marcar como interior" : "Marcar como exterior"}
            </button>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}

function UnitSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-8 w-40 rounded-lg" />
      <SkeletonSection>
        <SkeletonList rows={2} />
      </SkeletonSection>
      <SkeletonSection card>
        <SkeletonForm fields={4} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
