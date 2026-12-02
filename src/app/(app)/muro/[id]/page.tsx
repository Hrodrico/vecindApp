import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getWallPost, getWallTags } from "@/lib/data";
import { moduleHrefs } from "@/lib/navigation";
import { getNow, getSession } from "@/lib/session";
import { MAX_COMMENT } from "@/lib/wall";
import { Container } from "@/components/layout/Container";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { WallPostCard } from "@/components/wall/WallPostCard";
import {
  addWallCommentAction,
  addWallPhotoAction,
  deleteWallCommentAction,
  deleteWallPhotosAction,
  deleteWallPostAction,
  reorderWallPhotosAction,
  setWallLikeAction,
} from "../actions";
import { wallPostItems } from "../view";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";

// * Sin el título de la publicación: el metadato se genera sin sesión y la publicación es privada.
export const metadata: Metadata = {
  title: site.labels.wall,
};

/**
 * ! Con Cache Components, una ruta dinámica necesita al menos un parámetro conocido para prerenderizar
 * ! su esqueleto (encabezado y navegación). Las publicaciones son privadas y se leen con la sesión en
 * ! streaming: este id de marcador no existe y responde "no encontrada".
 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Publicación completa del muro: fotos, me gusta y comentarios. */
export default function WallPostPage({ params }: PageProps<"/muro/[id]">) {
  if (!site.modules.wall) notFound();

  return (
    <Container className="max-w-3xl space-y-4 py-6 lg:py-10">
      <Link
        href={moduleHrefs.wall}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
      >
        <ChevronLeftIcon className="h-4 w-4" />
        Volver al {site.labels.wall.toLowerCase()}
      </Link>
      <Suspense fallback={<PostSkeleton />}>
        <PostContent params={params} />
      </Suspense>
    </Container>
  );
}

async function PostContent({ params }: Pick<PageProps<"/muro/[id]">, "params">) {
  const [{ id }, { resident }, now, modules] = await Promise.all([params, getSession(), getNow(), getEnabledModules()]);
  if (!modules.wall) notFound();
  const [post, tags] = await Promise.all([getWallPost(id, resident.id), getWallTags()]);
  if (!post) notFound();
  const [item] = wallPostItems([post], tags, resident, now);

  return (
    <WallPostCard
      post={item}
      headingLevel={1}
      commentMaxLength={MAX_COMMENT}
      likeAction={setWallLikeAction}
      commentAction={addWallCommentAction}
      deleteCommentAction={deleteWallCommentAction}
      deletePostAction={deleteWallPostAction}
      deletePhotosAction={deleteWallPhotosAction}
      reorderPhotosAction={reorderWallPhotosAction}
      addPhotoAction={addWallPhotoAction}
      photoRules={site.wall}
    />
  );
}

function PostSkeleton() {
  return (
    <SkeletonPage>
      <div className="space-y-3 rounded-3xl border border-border p-4 sm:p-5">
        <Skeleton className="h-4 w-40 rounded" />
        <Skeleton className="h-8 w-3/4 rounded-lg" />
        <Skeleton className="h-4 rounded" />
        <Skeleton className="h-4 w-2/3 rounded" />
        <Skeleton className="aspect-video rounded-2xl" />
        <Skeleton className="h-11 w-40 rounded-full" />
      </div>
    </SkeletonPage>
  );
}
