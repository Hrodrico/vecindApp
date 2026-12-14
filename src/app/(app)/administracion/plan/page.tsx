import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getBoothTerm, getContractedToggles, getEnabledFeatures, getEnabledModules } from "@/lib/data";
import { featureParents, isContractedToggle, planKeys, type PlanKey } from "@/lib/features";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { site } from "@/lib/site";
import { Container } from "@/components/layout/Container";
import { ModuleToggleList, type ModuleToggleItem } from "@/components/admin/ModuleToggleList";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import type { FeatureKey, ModuleKey } from "@/types/site";
import { setPlanToggleAction } from "../actions";
import { boothFeatures, boothModules, toggleLabel } from "../toggles";

export const metadata: Metadata = {
  title: "Módulos contratados",
};

/** Qué contrató el condominio. Solo el super administrador; lo no contratado no lo ve nadie más. */
export default function PlanPage() {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href="/administracion" to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Módulos contratados</h1>
        <p className="mt-1 text-muted">Lo que incluye el plan de {site.name}.</p>
      </header>
      <Suspense fallback={<PlanSkeleton />}>
        <PlanContent />
      </Suspense>
    </Container>
  );
}

const isModule = (key: PlanKey): key is Extract<PlanKey, ModuleKey> => key in site.modules;

async function PlanContent() {
  const { resident } = await getSession();
  if (!can(resident, "plan:manage")) notFound();
  const [contracted, modules, features, term] = await Promise.all([
    getContractedToggles(),
    getEnabledModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const texts = { ...boothModules(term), ...boothFeatures(term) };
  const on = { ...modules, ...features };
  const inPlan: Record<string, boolean> = { ...contracted.modules, ...contracted.features };

  function item(key: PlanKey): ModuleToggleItem {
    const { description, help } = texts[key];
    return {
      key,
      label: toggleLabel(key),
      description,
      help,
      enabled: inPlan[key],
      stateText: !inPlan[key]
        ? "No contratado: nadie más lo ve"
        : on[key]
          ? "Contratado y encendido"
          : "Contratado, la administración aún no lo enciende",
      confirmOff: `${toggleLabel(key)} desaparece para todos, también para la administración. Sus datos se conservan y vuelven si lo contratas de nuevo.`,
      confirmOffLabel: "Quitar del plan",
    };
  }

  // * Solo lo que ofrece la config de este condominio. Las secciones van con su módulo; las sueltas, al final.
  const offered = planKeys.filter((key) => isContractedToggle(site, key));
  const sections = offered.filter((key) => !isModule(key)) as (PlanKey & FeatureKey)[];
  const loose = sections.filter((key) => featureParents[key] === null);

  return (
    <div className="space-y-4">
      <Alert severity="info">
        Al contratar un módulo, la administración lo ve en Administración y decide cuándo encenderlo para todos.
      </Alert>
      <ModuleToggleList
        items={[
          ...offered.filter(isModule).map((key) => ({
            ...item(key),
            open: true,
            sections: sections
              .filter((section) => featureParents[section] === key && contracted.modules[key])
              .map(item),
          })),
          ...loose.map(item),
        ]}
        toggleAction={setPlanToggleAction}
      />
    </div>
  );
}

function PlanSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={7} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
