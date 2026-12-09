import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getRetentionSettings } from "@/lib/data";
import { RETENTION_OPTIONS } from "@/lib/retention";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { RetentionForm } from "@/components/admin/RetentionForm";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { setRetentionAction } from "./actions";
import { retentionItems } from "./view";

export const metadata: Metadata = {
  title: "Plazos de conservación",
};

/** Cuánto se guarda cada dato personal antes de borrarse solo (administración y super administrador). */
export default function RetentionPage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href="/administracion" to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Plazos de conservación</h1>
        <p className="mt-1 text-muted">
          Cuánto tiempo se guarda cada dato personal. Pasado el plazo, se borra solo cada noche.
        </p>
      </header>
      <Suspense fallback={<RetentionSkeleton />}>
        <RetentionContent />
      </Suspense>
    </Container>
  );
}

async function RetentionContent() {
  const { resident } = await getSession();
  if (!can(resident.role, "retention:manage")) notFound();
  const settings = await getRetentionSettings();

  return (
    <div className="space-y-4">
      <Alert severity="info">
        La ley de protección de datos personales pide guardarlos solo el tiempo necesario e informar el plazo a los
        vecinos y a las visitas. Si acortas un plazo, lo que ya lo pasó se borra en el próximo borrado diario y no se
        puede recuperar.
      </Alert>
      <RetentionForm items={retentionItems(settings)} options={[...RETENTION_OPTIONS]} action={setRetentionAction} />
    </div>
  );
}

function RetentionSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonForm fields={4} />
    </SkeletonPage>
  );
}
