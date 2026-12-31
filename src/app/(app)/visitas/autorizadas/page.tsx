import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModuleOff } from "@/app/(app)/ModuleOff";
import { site } from "@/lib/site";
import { getBoothTerm, getEnabledFeatures, getVisitorPasses } from "@/lib/data";
import { localDate } from "@/lib/datetime";
import { moduleHrefs } from "@/lib/navigation";
import { isUnitHolder } from "@/lib/residents";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { MAX_ACTIVE_PASSES } from "@/lib/visitor-passes";
import { Container } from "@/components/layout/Container";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { QrIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { VisitorPassCard } from "@/components/visitors/VisitorPassCard";
import { VisitorPassForm } from "@/components/visitors/VisitorPassForm";
import { BoothText } from "../../booth-text";
import { cancelVisitorPassAction, createVisitorPassAction } from "./actions";
import { passDayOptions, visitorPassItem } from "./view";

export const metadata: Metadata = {
  title: "Visitas autorizadas",
};

/** Acceso previo: los titulares autorizan a una visita y le envían su QR. */
export default function VisitorPassesPage() {
  if (!site.modules.visitors || !site.features.visitorsPass) notFound();

  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={moduleHrefs.visitors} to={site.labels.visitors} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Visitas autorizadas</h1>
        <p className="mt-1 text-muted">
          <BoothText>
            Autoriza a quien esperas y envíale su QR: la conserjería lo escanea y entra más rápido. Las empresas que
            hacen trabajos en tu casa se autorizan aquí también.
          </BoothText>
        </p>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonSection>
              <SkeletonList rows={2} />
            </SkeletonSection>
            <SkeletonSection card>
              <SkeletonForm fields={4} />
            </SkeletonSection>
          </SkeletonPage>
        }
      >
        <PassesContent />
      </Suspense>
    </Container>
  );
}

async function PassesContent() {
  const [{ resident, unit }, modules, features, now, term] = await Promise.all([
    getSession(),
    getVisibleModules(),
    getEnabledFeatures(),
    getNow(),
    getBoothTerm(),
  ]);
  if (!modules.visitors || !features.visitorsPass) {
    return (
      <ModuleOff resident={resident}>
        Las visitas autorizadas con QR están desactivadas por la administración.
      </ModuleOff>
    );
  }
  if (!unit) notFound();
  if (!isUnitHolder(resident.relation)) {
    return <Alert severity="info">Las visitas las autorizan el propietario, su cónyuge o el arrendatario.</Alert>;
  }
  const passes = (await getVisitorPasses({ unitId: unit.id, from: localDate(now, site.timeZone) })).filter(
    (pass) => !pass.cancelledAt,
  );
  const pending = passes.filter((pass) => !pass.usedAt).length;

  return (
    <>
      <AddDisclosure id="autorizar" label="Autorizar visita o empresa" defaultOpen={passes.length === 0}>
        {pending < MAX_ACTIVE_PASSES ? (
          <VisitorPassForm
            action={createVisitorPassAction}
            unitId={unit.id}
            days={passDayOptions(now)}
            hidePhone={site.visitors.phone === "hidden"}
            term={term}
          />
        ) : (
          <Alert severity="warning">
            Tu vivienda ya tiene {MAX_ACTIVE_PASSES} visitas autorizadas. Anula alguna para agregar otra.
          </Alert>
        )}
      </AddDisclosure>
      <section aria-labelledby="autorizadas" className="space-y-3">
        <h2 id="autorizadas" className="text-lg font-semibold">
          De {unit.label}
        </h2>
        {passes.length > 0 ? (
          passes.map((pass) => (
            <VisitorPassCard key={pass.id} item={visitorPassItem(pass, now)} cancelAction={cancelVisitorPassAction} />
          ))
        ) : (
          <EmptyState
            size="compact"
            icon={<QrIcon />}
            title="Sin visitas autorizadas"
            description="Las que autorices para hoy y los próximos 7 días aparecerán aquí."
          />
        )}
      </section>
    </>
  );
}
