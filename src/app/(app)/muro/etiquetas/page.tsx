import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getWallTagUsage, getWallTags } from "@/lib/data";
import { moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { MAX_TAG } from "@/lib/wall";
import { Container } from "@/components/layout/Container";
import { TagManager } from "@/components/wall/TagManager";
import { manageWallTagAction } from "../actions";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "Etiquetas del muro",
};

/** Mantenedor de etiquetas: comité, administración y encargado de eventos. */
export default function WallTagsPage() {
  if (!site.modules.wall) notFound();

  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <Link href={moduleHrefs.wall} className="text-sm font-semibold text-primary underline">
          Volver al {site.labels.wall.toLowerCase()}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Etiquetas del muro</h1>
        <p className="mt-1 text-muted">
          Agrupan las publicaciones de todos los años (ej: Navidad, Fiestas Patrias, Avisos). Para dejar de usar una,
          desactívala: las publicaciones antiguas la conservan.
        </p>
      </header>
      <Suspense fallback={<TagsSkeleton />}>
        <TagsContent />
      </Suspense>
    </Container>
  );
}

async function TagsContent() {
  const [{ resident }, modules] = await Promise.all([getSession(), getEnabledModules()]);
  if (!modules.wall || !can(resident.role, "wall:publish")) notFound();
  const [tags, usage] = await Promise.all([getWallTags(), getWallTagUsage()]);

  return (
    <TagManager
      tags={tags.map((tag) => ({ ...tag, postCount: usage[tag.id] ?? 0 }))}
      maxLength={MAX_TAG}
      manageAction={manageWallTagAction}
    />
  );
}

function TagsSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={1} />
      </SkeletonSection>
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
