import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getWallPost, getWallTags, getBoothTerm } from "@/lib/data";
import { mutedMessage } from "@/lib/residents";
import { moduleHrefs } from "@/lib/navigation";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { MAX_COMMENT } from "@/lib/wall";
import { Container } from "@/components/layout/Container";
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
import { BackLink } from "@/components/ui/BackLink";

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
    <Container width="3xl" className="space-y-4 py-6 lg:py-10">
      <BackLink href={moduleHrefs.wall} to={`el ${site.labels.wall.toLowerCase()}`} />
      <Suspense fallback={<PostSkeleton />}>
        <PostContent params={params} />
      </Suspense>
    </Container>
  );
}

async function PostContent({ params }: Pick<PageProps<"/muro/[id]">, "params">) {
  const [{ id }, { resident }, now, modules] = await Promise.all([params, getSession(), getNow(), getVisibleModules()]);
  if (!modules.wall) notFound();
  const [post, tags, term] = await Promise.all([getWallPost(id, resident.id), getWallTags(), getBoothTerm()]);
  if (!post) notFound();
  const [item] = wallPostItems([post], tags, resident, now, term);
  const muted = mutedMessage(resident);

  return (
    <WallPostCard
      post={item}
      headingLevel={1}
      commentMaxLength={MAX_COMMENT}
      likeAction={muted ? undefined : setWallLikeAction}
      commentAction={muted ? undefined : addWallCommentAction}
      mutedReason={muted}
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
