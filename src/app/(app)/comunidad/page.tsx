import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getCommunityDirectory, getEnabledFeatures, getEnabledModules } from "@/lib/data";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { BankAccountCard } from "@/components/community/BankAccountCard";
import { ContactGroupList } from "@/components/community/ContactGroupList";
import { LinkList } from "@/components/community/LinkList";
import { NoticeList } from "@/components/ui/NoticeList";
import { InfoIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: site.labels.community,
};

export default function CommunityPage() {
  if (!site.modules.community) notFound();

  return (
    <Container className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.community}</h1>
        <p className="mt-1 text-muted">Contactos y datos para pagos de {site.shortName}.</p>
      </header>
      <Suspense fallback={<CommunitySkeleton />}>
        <CommunityContent />
      </Suspense>
    </Container>
  );
}

async function CommunityContent() {
  // * Datos personales de la comunidad: solo con sesión (hoy, modo demo).
  const [, modules, features, directory] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
    getCommunityDirectory(),
  ]);
  if (!modules.community) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-surface p-4">
        Esta sección está desactivada por la administración.
      </p>
    );
  }

  return (
    <>
      <section aria-labelledby="contactos" className="space-y-3">
        <h2 id="contactos" className="text-lg font-semibold">
          Contactos
        </h2>
        <ContactGroupList groups={directory.groups} />
      </section>

      {directory.bankAccount && (
        <section aria-labelledby="pagos" className="space-y-3">
          <h2 id="pagos" className="text-lg font-semibold">
            Cuenta del condominio
          </h2>
          <BankAccountCard account={directory.bankAccount} />
        </section>
      )}

      {features.communityDocuments && directory.links.length > 0 && (
        <section aria-labelledby="documentos" className="space-y-3">
          <h2 id="documentos" className="text-lg font-semibold">
            Documentos y formularios
          </h2>
          <LinkList links={directory.links} />
        </section>
      )}

      {features.communityInfo && (
        <NoticeList
          title="Información útil"
          items={directory.notes.map(({ id, title, text }) => ({
            id,
            title,
            message: text,
            icon: <InfoIcon className="h-5 w-5" />,
          }))}
        />
      )}
    </>
  );
}

function CommunitySkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={3} />
      </SkeletonSection>
      <SkeletonSection>
        <Skeleton className="h-32 rounded-3xl" />
      </SkeletonSection>
    </SkeletonPage>
  );
}
