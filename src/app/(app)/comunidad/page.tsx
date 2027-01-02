import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getBoothTerm, getCommunityDirectory, getConciergesOnDuty, getEnabledFeatures } from "@/lib/data";
import { directoryAccess } from "@/lib/directory";
import { getSession, getVisibleModules } from "@/lib/session";
import { DIRECTORY_HREF } from "../administracion/directorio/view";
import { onDutyChanges, onDutyItems } from "../conserjes/view";
import { OnDutyCard } from "@/components/concierge/OnDutyCard";
import { RefreshAt } from "@/components/ui/RefreshAt";
import { Container } from "@/components/layout/Container";
import { BankAccountCard } from "@/components/community/BankAccountCard";
import { ContactGroupList } from "@/components/community/ContactGroupList";
import { LinkList } from "@/components/community/LinkList";
import { NoticeList } from "@/components/ui/NoticeList";
import { InfoIcon, PencilIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import { Skeleton, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: site.labels.community,
};

export default function CommunityPage() {
  if (!site.modules.community) notFound();

  return (
    <Container className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.community}</h1>
        <p className="mt-1 text-muted">Contactos, cuenta para pagos, documentos e información útil.</p>
      </header>
      <Suspense fallback={<CommunitySkeleton />}>
        <CommunityContent />
      </Suspense>
    </Container>
  );
}

async function CommunityContent() {
  // * Datos personales de la comunidad: solo con sesión (hoy, modo demo).
  const [{ resident }, modules, features, directory] = await Promise.all([
    getSession(),
    getVisibleModules(),
    getEnabledFeatures(),
    getCommunityDirectory(),
  ]);
  if (!modules.community) {
    return (
      <Alert severity="info" role="status">
        Esta sección está desactivada por la administración.
      </Alert>
    );
  }

  const [onDuty, term] = await Promise.all([
    features.conciergeOnDuty && resident.role !== "concierge" ? getConciergesOnDuty() : null,
    getBoothTerm(),
  ]);
  const canEdit = directoryAccess(resident) !== null;

  return (
    <>
      {canEdit && (
        <PageTools
          label="Herramientas de comunidad"
          items={[{ href: DIRECTORY_HREF, label: "Editar directorio", icon: <PencilIcon /> }]}
        />
      )}
      {onDuty && (
        <>
          <RefreshAt at={onDutyChanges(onDuty)} />
          <OnDutyCard items={onDutyItems(onDuty, term)} />
        </>
      )}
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
