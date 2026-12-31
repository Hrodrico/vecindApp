import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { MAX_TEMPLATES } from "@/lib/announcements";
import { getAnnouncementTemplates, getEnabledFeatures } from "@/lib/data";
import { can } from "@/lib/roles";
import { getSession, getVisibleModules } from "@/lib/session";
import { TemplateCard } from "@/components/announcements/TemplateCard";
import { TemplateForm } from "@/components/announcements/TemplateForm";
import { Container } from "@/components/layout/Container";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { deleteAnnouncementTemplateAction, saveAnnouncementTemplateAction } from "../actions";
import { ANNOUNCEMENTS_HREF } from "../view";

export const metadata: Metadata = {
  title: `Avisos rápidos · ${site.labels.announcements}`,
};

/** Mantenedor de los avisos rápidos: conserjería, administración y super administrador. */
export default function AnnouncementTemplatesPage() {
  if (!site.modules.announcements) notFound();
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={ANNOUNCEMENTS_HREF} to={site.labels.announcements} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Avisos rápidos</h1>
        <p className="mt-1 text-muted">
          Lo que se avisa una y otra vez, ya escrito. Al tocarlo, el formulario se abre lleno: se agrega una foto o la
          hora y se publica.
        </p>
      </header>
      <Suspense fallback={<TemplatesSkeleton />}>
        <TemplatesContent />
      </Suspense>
    </Container>
  );
}

async function TemplatesContent() {
  const [{ resident }, modules] = await Promise.all([getSession(), getVisibleModules()]);
  if (!modules.announcements || !can(resident, "announcements:templates")) notFound();
  const [templates, features] = await Promise.all([getAnnouncementTemplates(), getEnabledFeatures()]);
  const canPush = features.pushNotices;

  return (
    <>
      {templates.length > 0 && (
        <ul aria-label="Avisos rápidos" className="space-y-3">
          {templates.map((template) => (
            <li key={template.id}>
              <TemplateCard
                template={template}
                canPush={canPush}
                saveAction={saveAnnouncementTemplateAction}
                deleteAction={deleteAnnouncementTemplateAction}
              />
            </li>
          ))}
        </ul>
      )}
      {templates.length < MAX_TEMPLATES ? (
        <AddDisclosure id="add-template" label="Agregar aviso rápido" defaultOpen={templates.length === 0}>
          <TemplateForm action={saveAnnouncementTemplateAction} canPush={canPush} submitLabel="Agregar aviso rápido" />
        </AddDisclosure>
      ) : (
        <Alert severity="info">
          Llegaste a los {MAX_TEMPLATES} avisos rápidos. Para agregar otro, borra uno que ya no uses.
        </Alert>
      )}
    </>
  );
}

function TemplatesSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonList rows={3} />
      <SkeletonSection card>
        <SkeletonForm fields={3} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
