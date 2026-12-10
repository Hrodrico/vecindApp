import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledFeatures, getPendingMaintenance, getUnits } from "@/lib/data";
import { getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { MaintenanceReportForm } from "@/components/maintenance/MaintenanceReportForm";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { startMaintenanceAction, uploadMaintenancePhotoAction } from "../actions";
import { MAINTENANCE_HREF, MAINTENANCE_TITLE, maintenanceHref, maintenanceViewer, reportableUnitIds } from "../view";
import { BackLink } from "@/components/ui/BackLink";

export const metadata: Metadata = {
  title: "Reportar un problema",
};

export default function ReportMaintenancePage() {
  if (!site.modules.maintenance) notFound();
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={MAINTENANCE_HREF} to={MAINTENANCE_TITLE} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Reportar un problema</h1>
        <p className="mt-1 text-muted">El comité y la administración lo revisan y te muestran el avance.</p>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonSection card>
              <SkeletonForm fields={4} />
            </SkeletonSection>
          </SkeletonPage>
        }
      >
        <ReportContent />
      </Suspense>
    </Container>
  );
}

async function ReportContent() {
  const [session, modules, features] = await Promise.all([getSession(), getVisibleModules(), getEnabledFeatures()]);
  if (!modules.maintenance) notFound();
  const [units, allowed, pending] = await Promise.all([
    getUnits(),
    reportableUnitIds(session),
    getPendingMaintenance(maintenanceViewer(session)),
  ]);
  const rules = site.maintenance;
  return (
    <section aria-label="Reportar" className="rounded-3xl bg-surface p-4 sm:p-6">
      <MaintenanceReportForm
        categories={rules.categories}
        units={units.filter((unit) => allowed.includes(unit.id)).map((unit) => ({ value: unit.id, label: unit.label }))}
        rules={{ ...rules, maxPhotos: rules.maxPhotosPerRequest }}
        startAction={startMaintenanceAction}
        uploadAction={uploadMaintenancePhotoAction}
        detailBase={MAINTENANCE_HREF}
        // * Para avisar si ya lo reportaron: comunes pendientes, que se filtran por la categoría elegida.
        similar={pending
          .filter((request) => request.scope === "common")
          .map((request) => ({
            id: request.id,
            title: request.title,
            category: request.category,
            href: maintenanceHref(request.id),
          }))}
        supportEnabled={features.maintenanceSupport}
      />
    </section>
  );
}
