import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getBoothTerm,
  getContractedToggles,
  getEnabledFeatures,
  getEnabledModules,
  getPeople,
  getUnits,
} from "@/lib/data";
import { committeePositionOptions } from "@/lib/committee";
import { featureParents, isContractedToggle } from "@/lib/features";
import { can, committeeFeatures } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { site } from "@/lib/site";
import { Container } from "@/components/layout/Container";
import { CommitteePositionsForm } from "@/components/admin/CommitteePositionsForm";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { buttonClass } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { HelpTip } from "@/components/ui/HelpTip";
import { UsersIcon } from "@/components/ui/icons";
import { SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { setModuleEnabledAction } from "../../actions";
import { setCommitteePositionsAction, setCommitteeResponsibleAction } from "../actions";
import { boothFeatures } from "../toggles";
import { NEIGHBORS_HREF } from "../vecinos/view";

export const metadata: Metadata = {
  title: "Comité",
};

/** Qué puede hacer el comité y quiénes son sus responsables: lo deciden la administración y el super administrador. */
export default function CommitteePage() {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href="/administracion" to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Comité</h1>
        <p className="mt-1 text-muted">Quiénes son sus responsables y qué pueden hacer en la app.</p>
      </header>
      <Suspense fallback={<CommitteeSkeleton />}>
        <CommitteeContent />
      </Suspense>
    </Container>
  );
}

async function CommitteeContent() {
  const { resident } = await getSession();
  if (!can(resident, "committee:manage")) notFound();
  const [people, units, contracted, modules, enabled, term] = await Promise.all([
    getPeople(),
    getUnits(),
    getContractedToggles(),
    getEnabledModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const members = people
    .filter((person) => person.active && person.role === "committee")
    .toSorted((a, b) => a.name.localeCompare(b.name, "es"));
  const unitLabel = (id: string) => units.find((unit) => unit.id === id)?.label;
  const features = boothFeatures(term);
  // * "Gestionar a los conserjes" solo tiene sentido con el conserje de turno contratado.
  const permissions = committeeFeatures.filter(
    (key) =>
      isContractedToggle(contracted, key) && (key !== "conciergeCommitteeManage" || contracted.features.conciergeShift),
  );

  return (
    <div className="space-y-8">
      <section aria-labelledby="responsables" className="space-y-3">
        <div>
          <div className="flex items-center">
            <h2 id="responsables" className="text-lg font-semibold">
              Responsables
            </h2>
            <HelpTip
              about="Responsables"
              text="El presidente o quienes la administración estime. Los demás integrantes usan la app como cualquier vecino. Alguien nuevo en el comité parte sin ser responsable."
            />
          </div>
          <p className="text-sm text-muted">Los permisos de más abajo valen solo para ellos.</p>
        </div>
        {members.length > 0 ? (
          <>
            {!members.some((person) => person.committeeResponsible) && (
              <Alert severity="warning" role="status">
                Nadie del comité es responsable: los permisos de más abajo no le valen a nadie.
              </Alert>
            )}
            <ModuleToggleList
              items={members.map((person) => ({
                key: person.id,
                label: person.name,
                description: person.memberships.flatMap((m) => unitLabel(m.unitId) ?? []).join(", "),
                enabled: Boolean(person.committeeResponsible),
                stateText: person.committeeResponsible ? "Responsable" : "Sin permisos del comité",
              }))}
              toggleAction={setCommitteeResponsibleAction}
            />
          </>
        ) : (
          <EmptyState
            size="compact"
            icon={<UsersIcon />}
            title="Nadie tiene el perfil Comité"
            description="Asígnalo en Vecinos, al editar los datos de la persona."
            action={
              <Link href={NEIGHBORS_HREF} className={buttonClass("secondary", "sm")}>
                Ir a Vecinos
              </Link>
            }
          />
        )}
      </section>

      {members.length > 0 && (
        <section aria-labelledby="cargos" className="space-y-3">
          <div>
            <h2 id="cargos" className="text-lg font-semibold">
              Cargos
            </h2>
            <p className="text-sm text-muted">
              Así salen en el directorio de Comunidad. Cada integrante elige en Mi Perfil cómo se escribe su cargo y si
              muestra su celular.
            </p>
          </div>
          <CommitteePositionsForm
            members={members.map((person) => ({
              id: person.id,
              name: person.name,
              units: person.memberships.flatMap((m) => unitLabel(m.unitId) ?? []).join(", "),
              position: person.committeePosition,
            }))}
            options={committeePositionOptions(site.committee.positions)}
            action={setCommitteePositionsAction}
          />
        </section>
      )}

      <section aria-labelledby="permisos" className="space-y-3">
        <div>
          <h2 id="permisos" className="text-lg font-semibold">
            Qué pueden hacer
          </h2>
          <p className="text-sm text-muted">Además de lo que hace cualquier vecino.</p>
        </div>
        <ModuleToggleList
          items={permissions.map((key) => {
            const parent = featureParents[key];
            return {
              key,
              ...features[key],
              enabled: enabled[key],
              parentLabel: parent ? site.labels[parent] : undefined,
              locked: parent !== null && !modules[parent],
            };
          })}
          toggleAction={setModuleEnabledAction}
        />
      </section>
    </div>
  );
}

function CommitteeSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={2} />
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonList rows={5} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
