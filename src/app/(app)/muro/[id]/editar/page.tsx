import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getWallPost, getWallTags } from "@/lib/data";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { MAX_BODY, MAX_TITLE } from "@/lib/wall";
import { Container } from "@/components/layout/Container";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { WallPostEditForm } from "@/components/wall/WallPostEditForm";
import { updateWallPostAction } from "../../actions";
import { wallPostHref } from "../../view";
import { Skeleton, SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: `Editar publicación · ${site.labels.wall}`,
};

/** ! Igual que /muro/[id]: un id de marcador para prerenderizar el esqueleto con Cache Components. */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Editar una publicación del muro: solo su autor. */
export default function EditWallPostPage({ params }: PageProps<"/muro/[id]/editar">) {
  if (!site.modules.wall) notFound();

  return (
    <Container className="max-w-3xl space-y-4 py-6 lg:py-10">
      <Suspense fallback={<EditPostSkeleton />}>
        <EditContent params={params} />
      </Suspense>
    </Container>
  );
}

async function EditContent({ params }: Pick<PageProps<"/muro/[id]/editar">, "params">) {
  const [{ id }, { resident }, modules] = await Promise.all([params, getSession(), getEnabledModules()]);
  if (!modules.wall || !can(resident.role, "wall:publish")) notFound();
  const [post, tags] = await Promise.all([getWallPost(id, resident.id), getWallTags()]);
  if (!post || post.author.id !== resident.id) notFound();

  return (
    <>
      <Link
        href={wallPostHref(post.id)}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
      >
        <ChevronLeftIcon className="h-4 w-4" />
        Volver a la publicación
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">Editar publicación</h1>
      <p className="text-muted">Puedes cambiar el título, el texto y la etiqueta. Las fotos se mantienen.</p>
      <WallPostEditForm
        post={{ id: post.id, title: post.title, body: post.body, tagId: post.tagId }}
        // * La etiqueta que ya tiene se ofrece aunque esté desactivada.
        tags={tags
          .filter((tag) => tag.active || tag.id === post.tagId)
          .map((tag) => ({ value: tag.id, label: tag.name }))}
        maxTitle={MAX_TITLE}
        maxBody={MAX_BODY}
        action={updateWallPostAction}
        cancelHref={wallPostHref(post.id)}
      />
    </>
  );
}

function EditPostSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-8 w-56 rounded-lg" />
      <SkeletonForm fields={3} tone="surface" />
    </SkeletonPage>
  );
}
