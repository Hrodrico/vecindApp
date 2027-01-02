import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { isNightTime } from "@/lib/announcements";
import { boothText, type BoothTerm } from "@/lib/booth-terms";
import {
  getAnnouncementTemplates,
  getBoothTerm,
  getCertificateIssuer,
  getConcierges,
  getConciergeSettings,
  getEnabledFeatures,
  getUnits,
} from "@/lib/data";
import { canManageConcierges } from "@/lib/concierges";
import { localDate, localTime } from "@/lib/datetime";
import { CONCIERGES_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { fullCommunityName } from "@/lib/site-name";
import { CONCIERGE_SHIFTS_PERMISSION } from "@/lib/concierge-shifts";
import { parseReplacement } from "@/lib/replacement";
import { getNow, getSession, getVisibleModules, type Session } from "@/lib/session";
import type { AnnouncementKind, Concierge } from "@/types/content";
import { AnnouncementComposer, type AnnouncementPhrase } from "@/components/announcements/AnnouncementComposer";
import { Container } from "@/components/layout/Container";
import { Alert } from "@/components/ui/Alert";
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
import { ANNOUNCEMENTS_HREF, announcementPhrases, conciergeIntroduction } from "../view";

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
  const conciergeId = typeof params.conserje === "string" ? params.conserje : undefined;
  const [units, features, term, templates, concierges] = await Promise.all([
    getUnits(),
    getEnabledFeatures(),
    getBoothTerm(),
    templateId ? getAnnouncementTemplates() : [],
    conciergeId && canManageConcierges(resident) ? getConcierges() : [],
  ]);
  // * Un aviso rápido que ya no existe abre el formulario vacío.
  // * Lo mismo con un conserje que ya no está aprobado.
  const concierge = concierges.find(({ id, status }) => id === conciergeId && status === "approved");
  const today = localDate(now, site.timeZone);
  const introduction = concierge && (await introduce(concierge, { params, resident, term, today }));
  const template = introduction?.template ?? templates.find((item) => item.id === templateId);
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
      attachment={introduction?.attachment}
      attachedPhoto={introduction?.photo}
      rules={site.announcements}
      today={today}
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
  if (!template) return composer;
  return (
    <>
      {concierge && !concierge.photo && (
        <Alert severity="warning">
          {boothText(`${concierge.firstName} no tiene foto: la ficha sale solo con su nombre.`, term)}{" "}
          <Link href={CONCIERGES_HREF} className="font-semibold text-primary underline">
            Agregar su foto
          </Link>
        </Alert>
      )}
      <RemountOnShow>{composer}</RemountOnShow>
    </>
  );
}

/** El aviso que presenta a un conserje. Lo firma la administración, con su empresa, solo si es ella quien publica. */
async function introduce(
  concierge: Concierge,
  context: {
    params: Record<string, string | string[] | undefined>;
    resident: Session["resident"];
    term: BoothTerm;
    today: string;
  },
) {
  const { params, resident, term, today } = context;
  const administration = can(resident, CONCIERGE_SHIFTS_PERMISSION);
  const [{ shiftTimes }, issuer] = await Promise.all([
    getConciergeSettings(),
    administration ? getCertificateIssuer() : null,
  ]);
  const community = fullCommunityName(site.kind, site.name);
  return conciergeIntroduction({
    concierge,
    period: parseReplacement(params, shiftTimes),
    term,
    signature: administration
      ? [`Administración ${community}`, ...(issuer?.companyName ? [issuer.companyName] : [])]
      : [community],
    today,
    shiftTimes,
  });
}
