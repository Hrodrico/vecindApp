import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { canEditAnnouncement } from "@/lib/announcements";
import { getAnnouncement } from "@/lib/data";
import { announcementHref } from "@/lib/navigation";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { AnnouncementEditForm } from "@/components/announcements/AnnouncementEditForm";
import { Container } from "@/components/layout/Container";
import { BackLink } from "@/components/ui/BackLink";
import { Skeleton, SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { updateAnnouncementAction } from "../../actions";
import { announcementViewer } from "../../view";

export const metadata: Metadata = {
  title: `Editar aviso · ${site.labels.announcements}`,
};

/** ! Un id de marcador para prerenderizar el esqueleto con Cache Components (ver /muro/[id]). */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Corregir un aviso publicado: quien lo publicó o la administración. */
export default function EditAnnouncementPage({ params }: PageProps<"/avisos/[id]/editar">) {
  if (!site.modules.announcements) notFound();
  return (
    <Container width="2xl" className="space-y-4 py-6 lg:py-10">
      <Suspense
        fallback={
          <SkeletonPage>
            <Skeleton className="h-8 w-56 rounded-lg" />
            <SkeletonForm fields={4} tone="surface" />
          </SkeletonPage>
        }
      >
        <EditContent params={params} />
      </Suspense>
    </Container>
  );
}

async function EditContent({ params }: Pick<PageProps<"/avisos/[id]/editar">, "params">) {
  const [{ id }, session, now, modules] = await Promise.all([params, getSession(), getNow(), getVisibleModules()]);
  if (!modules.announcements) notFound();
  const viewer = announcementViewer(session, now);
  const item = await getAnnouncement(id, viewer);
  if (!item || !canEditAnnouncement(session.resident, item)) notFound();

  return (
    <>
      <header>
        <BackLink href={announcementHref(item.id)} to="el aviso" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Editar aviso</h1>
        <p className="mt-1 text-muted">
          Las fotos y a quién le llegó no cambian, y no se vuelve a avisar. Si cambió todo, publica uno nuevo.
        </p>
      </header>
      <AnnouncementEditForm
        id={item.id}
        kind={item.kind}
        initial={{
          title: item.title,
          body: item.body,
          eventOn: item.eventOn ?? "",
          fromTime: item.fromTime ?? "",
          toTime: item.toTime ?? "",
          visibleUntil: item.visibleUntil,
        }}
        today={viewer.today}
        action={updateAnnouncementAction}
        cancelHref={announcementHref(item.id)}
      />
    </>
  );
}
