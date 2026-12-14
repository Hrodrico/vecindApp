import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { isNightTime } from "@/lib/announcements";
import { boothText } from "@/lib/booth-terms";
import { getBoothTerm, getEnabledFeatures, getUnits } from "@/lib/data";
import { localDate, localTime } from "@/lib/datetime";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import type { AnnouncementKind } from "@/types/content";
import { AnnouncementComposer, type AnnouncementPhrase } from "@/components/announcements/AnnouncementComposer";
import { Container } from "@/components/layout/Container";
import { BackLink } from "@/components/ui/BackLink";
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
export default function NewAnnouncementPage() {
  if (!site.modules.announcements) notFound();
  return (
    <Container width="2xl" className="space-y-5 py-6 lg:py-10">
      <header>
        <BackLink href={ANNOUNCEMENTS_HREF} to={site.labels.announcements} />
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Publicar un aviso</h1>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonForm fields={5} tone="surface" />
          </SkeletonPage>
        }
      >
        <NewAnnouncementContent />
      </Suspense>
    </Container>
  );
}

async function NewAnnouncementContent() {
  const [{ resident }, modules, now] = await Promise.all([getSession(), getVisibleModules(), getNow()]);
  if (!modules.announcements || !can(resident, "announcements:publish")) notFound();
  const [units, features, term] = await Promise.all([getUnits(), getEnabledFeatures(), getBoothTerm()]);
  const phrases = Object.fromEntries(
    Object.entries(announcementPhrases).map(([kind, list]) => [
      kind,
      list.map((phrase) => ({ ...phrase, body: boothText(phrase.body, term) })),
    ]),
  ) as Record<AnnouncementKind, AnnouncementPhrase[]>;

  return (
    <AnnouncementComposer
      units={units.map((unit) => ({ value: unit.id, label: unit.label }))}
      phrases={phrases}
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
}
