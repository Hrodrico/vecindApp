import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getBlockedPeople, getPeople, getUnits, getVehicles } from "@/lib/data";
import { inactiveNeighbors, neighborUnits, peopleWithoutUnit } from "@/lib/residents";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { NeighborDirectory } from "@/components/residents/NeighborDirectory";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { setPersonActiveAction } from "./actions";
import { neighborUnitItems } from "./view";
import { ActionForm } from "@/components/ui/ActionForm";
import { BackLink } from "@/components/ui/BackLink";

export const metadata: Metadata = {
  title: "Vecinos",
};

/** Mantención de vecinos: quiénes viven en cada vivienda, sus patentes y las arrendadas. */
export default function NeighborsPage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href="/administracion" to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Vecinos</h1>
        <p className="mt-1 text-muted">Personas, patentes y casas arrendadas. Toca una vivienda para editarla.</p>
      </header>
      <Suspense fallback={<NeighborsSkeleton />}>
        <NeighborsContent />
      </Suspense>
    </Container>
  );
}

async function NeighborsContent() {
  const { resident } = await getSession();
  if (!can(resident.role, "residents:manage")) notFound();
  const [units, people, vehicles, blocked] = await Promise.all([
    getUnits(),
    getPeople(),
    getVehicles(),
    // * Solo el super administrador sabe quién está bloqueado (al resto le llega vacío).
    can(resident.role, "people:block") ? getBlockedPeople() : Promise.resolve<string[]>([]),
  ]);
  const withoutUnit = peopleWithoutUnit(people);
  const inactive = inactiveNeighbors(people);

  return (
    <div className="space-y-8">
      <NeighborDirectory items={neighborUnitItems(neighborUnits(units, people, vehicles), blocked)} />

      {withoutUnit.length > 0 && (
        <section aria-labelledby="sin-vivienda" className="space-y-3">
          <h2 id="sin-vivienda" className="text-lg font-semibold">
            Sin vivienda
          </h2>
          <p className="text-sm text-muted">
            Siguen en la app, pero no están en ninguna casa. Asígnalos desde la vivienda que corresponda.
          </p>
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {withoutUnit.map((person) => (
              <li key={person.id} className="p-3">
                <p className="font-semibold">{person.name}</p>
                <p className="text-sm break-all text-muted">{person.email ?? "Sin correo"}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {inactive.length > 0 && (
        <section aria-labelledby="dados-de-baja" className="space-y-3">
          <h2 id="dados-de-baja" className="text-lg font-semibold">
            Dados de baja
          </h2>
          <p className="text-sm text-muted">No pueden ingresar. Se conserva su historial; si vuelven, reactívalos.</p>
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {inactive.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-semibold">{person.name}</p>
                  <p className="text-sm break-all text-muted">{person.email ?? "Sin correo"}</p>
                </div>
                <ActionForm action={setPersonActiveAction}>
                  <input type="hidden" name="personId" value={person.id} />
                  <input type="hidden" name="active" value="true" />
                  <button
                    type="submit"
                    aria-label={`Reactivar a ${person.name}`}
                    className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none"
                  >
                    Reactivar
                  </button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function NeighborsSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-12" />
      <Skeleton className="h-6 w-40 rounded-lg" />
      <SkeletonList rows={5} />
    </SkeletonPage>
  );
}
