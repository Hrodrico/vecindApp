import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { isNightTime } from "@/lib/announcements";
import { boothText } from "@/lib/booth-terms";
import { getAnnouncementTemplates, getBoothTerm, getEnabledFeatures, getUnits } from "@/lib/data";
import { localDate, localTime } from "@/lib/datetime";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import type { AnnouncementKind } from "@/types/content";
import { AnnouncementComposer, type AnnouncementPhrase } from "@/components/announcements/AnnouncementComposer";
import { Container } from "@/components/layout/Container";
import { BackLink } from "@/components/ui/BackLink";
import { RemountOnShow } from "@/components/ui/RemountOnShow";
import { SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import {
  discardAnnouncementAction,
  publishAnnouncementAction,
  startAnnouncementAction,
  uploadAnnouncementDocumentAction,
  uploadAnnouncementPhotoAction,
} from "../actions";
import { ANNOUNCEMENTS_HREF, announcementPhrases } from "../view";

export const metadata: Metadata = {
  title: `Publicar un aviso · ${site.labels.announcements}`,
};

/** Publicar un aviso: conserjería, administración y el comité habilitado. */
export default function NewAnnouncementPage({ searchParams }: PageProps<"/avisos/nuevo">) {
  if (!site.modules.announcements) notFound();
  return (
    <Container width="2xl" className="space-y-5 py-6 lg:py-10">
      <header>
        <BackLink href={ANNOUNCEMENTS_HREF} to={site.labels.announcements} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Publicar un aviso</h1>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonForm fields={5} tone="surface" />
          </SkeletonPage>
        }
      >
        <NewAnnouncementContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function NewAnnouncementContent({ searchParams }: Pick<PageProps<"/avisos/nuevo">, "searchParams">) {
  const [{ resident }, modules, now, params] = await Promise.all([
    getSession(),
    getVisibleModules(),
    getNow(),
    searchParams,
  ]);
  if (!modules.announcements || !can(resident, "announcements:publish")) notFound();
  const templateId = typeof params.rapido === "string" ? params.rapido : undefined;
  const [units, features, term, templates] = await Promise.all([
    getUnits(),
    getEnabledFeatures(),
    getBoothTerm(),
    templateId ? getAnnouncementTemplates() : [],
  ]);
  // * Un aviso rápido que ya no existe abre el formulario vacío.
  const template = templates.find((item) => item.id === templateId);
  const phrases = Object.fromEntries(
    Object.entries(announcementPhrases).map(([kind, list]) => [
      kind,
      list.map(({ label, title, body }) => ({
        label: boothText(label, term),
        title: boothText(title, term),
        body: boothText(body, term),
      })),
    ]),
  ) as Record<AnnouncementKind, AnnouncementPhrase[]>;

  const composer = (
    <AnnouncementComposer
      // * Otro aviso rápido, o el mismo ya corregido: el formulario parte de nuevo con lo que trae ahora.
      key={template ? JSON.stringify(template) : "blank"}
      units={units.map((unit) => ({ value: unit.id, label: unit.label }))}
      phrases={phrases}
      template={template}
      rules={site.announcements}
      today={localDate(now, site.timeZone)}
      night={isNightTime(localTime(now, site.timeZone))}
      canPush={features.pushNotices}
      startAction={startAnnouncementAction}
      uploadAction={uploadAnnouncementPhotoAction}
      documentAction={uploadAnnouncementDocumentAction}
      publishAction={publishAnnouncementAction}
      discardAction={discardAnnouncementAction}
      detailBase={ANNOUNCEMENTS_HREF}
    />
  );
  // * Con un aviso rápido, cada vez que se entra parte lleno, nunca con lo que quedó de la vez anterior.
  return template ? <RemountOnShow>{composer}</RemountOnShow> : composer;
}
