import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getWallPosts, getWallTags } from "@/lib/data";
import { ADMIN_HREF, moduleHrefs, UPCOMING_EVENT_HREF, WALL_TAGS_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { pageCount, parsePage } from "@/lib/pagination";
import { MAX_BODY, MAX_TITLE } from "@/lib/wall";
import { Container } from "@/components/layout/Container";
import { TagFilter } from "@/components/wall/TagFilter";
import { WallComposer } from "@/components/wall/WallComposer";
import { Pagination } from "@/components/ui/Pagination";
import { PendingContent, PendingNavigation } from "@/components/ui/PendingNavigation";
import { WallPostTile } from "@/components/wall/WallPostTile";
import {
  discardWallDraftAction,
  publishWallPostAction,
  setWallLikeAction,
  startWallPostAction,
  uploadWallPhotoAction,
} from "./actions";
import { wallPostTileItems } from "./view";
import { Skeleton, SkeletonGrid, SkeletonPage } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { CalendarIcon, TagIcon, WallIcon } from "@/components/ui/icons";
import { AddDisclosure } from "@/components/ui/AddDisclosure";

const toolClass =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-accent/15 hover:shadow-lg active:translate-y-0 active:scale-[0.97] active:shadow-none motion-reduce:transform-none";

export const metadata: Metadata = {
  title: site.labels.wall,
};

export default function WallPage({ searchParams }: PageProps<"/muro">) {
  if (!site.modules.wall) notFound();

  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.wall}</h1>
        <p className="mt-1 text-muted">Noticias y actividades de la comunidad.</p>
      </header>
      <Suspense fallback={<WallSkeleton />}>
        <WallContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function WallContent({ searchParams }: Pick<PageProps<"/muro">, "searchParams">) {
  const [{ resident }, now, modules, params] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    searchParams,
  ]);
  if (!modules.wall) {
    return (
      <Alert severity="info" role="status">
        El muro está desactivado por la administración.
        {can(resident.role, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlo en Administración
            </Link>
          </>
        )}
      </Alert>
    );
  }

  const tags = await getWallTags();
  const tagParam = typeof params.etiqueta === "string" ? params.etiqueta : undefined;
  const tag = tags.find((t) => t.id === tagParam);
  const perPage = site.wall.postsPerPage;
  // * La página pedida puede no existir aún (ej: se borraron publicaciones): se acota tras saber el total.
  const requested = parsePage(params.pagina, Number.MAX_SAFE_INTEGER);
  let { posts, total } = await getWallPosts({
    tagId: tag?.id,
    offset: (requested - 1) * perPage,
    limit: perPage,
    viewerId: resident.id,
  });
  const pages = pageCount(total, perPage);
  const page = Math.min(requested, pages);
  if (page !== requested) {
    ({ posts, total } = await getWallPosts({
      tagId: tag?.id,
      offset: (page - 1) * perPage,
      limit: perPage,
      viewerId: resident.id,
    }));
  }
  const hrefFor = (n: number) => {
    const query = new URLSearchParams();
    if (tag) query.set("etiqueta", tag.id);
    if (n > 1) query.set("pagina", String(n));
    const search = query.toString();
    return search ? `${moduleHrefs.wall}?${search}` : moduleHrefs.wall;
  };
  const publisher = can(resident.role, "wall:publish");
  // * Filtro: las etiquetas activas y la que se está viendo, aunque esté desactivada.
  const filterTags = tags.filter((t) => t.active || t.id === tag?.id);

  return (
    <>
      {publisher && (
        <>
          {/* * Lo que maneja quien publica, aparte del formulario: se usa de vez en cuando. */}
          <nav aria-label="Herramientas del muro" className="flex flex-wrap gap-2">
            <Link href={WALL_TAGS_HREF} className={toolClass}>
              <TagIcon className="h-4 w-4 text-primary" />
              Etiquetas
            </Link>
            <Link href={UPCOMING_EVENT_HREF} className={toolClass}>
              <CalendarIcon className="h-4 w-4 text-primary" />
              Próximo evento
            </Link>
          </nav>
          <AddDisclosure id="nueva-publicacion" label="Nueva publicación">
            <WallComposer
              tags={tags.filter((t) => t.active).map((t) => ({ value: t.id, label: t.name }))}
              rules={site.wall}
              maxTitle={MAX_TITLE}
              maxBody={MAX_BODY}
              startAction={startWallPostAction}
              uploadAction={uploadWallPhotoAction}
              publishAction={publishWallPostAction}
              discardAction={discardWallDraftAction}
            />
          </AddDisclosure>
        </>
      )}

      {/* * Al cambiar de etiqueta o de página, la grilla muestra su esqueleto mientras carga (PendingNavigation). */}
      <PendingNavigation>
        {filterTags.length > 0 && (
          <TagFilter
            items={[
              { href: moduleHrefs.wall, label: "Todo", current: !tag },
              ...filterTags.map((t) => ({
                href: `${moduleHrefs.wall}?etiqueta=${t.id}`,
                label: t.name,
                current: t.id === tag?.id,
              })),
            ]}
          />
        )}

        <PendingContent fallback={<WallGridSkeleton />}>
          {posts.length === 0 ? (
            <EmptyState
              icon={<WallIcon />}
              title={tag ? `Aún no hay publicaciones de ${tag.name}` : "Aún no hay publicaciones"}
              description={
                tag
                  ? "Prueba con otra etiqueta o mira todas las publicaciones."
                  : "Aquí aparecerán las noticias y actividades de la comunidad."
              }
            />
          ) : (
            <ul aria-label="Publicaciones" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {wallPostTileItems(posts, tags, now).map((item) => (
                <li key={item.id}>
                  <WallPostTile item={item} likeAction={resident.blocked ? undefined : setWallLikeAction} />
                </li>
              ))}
            </ul>
          )}
        </PendingContent>

        <Pagination page={page} pageCount={pages} hrefFor={hrefFor} />
      </PendingNavigation>
    </>
  );
}

function WallSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-12 rounded-2xl" />
      <div className="flex gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-20 rounded-full" />
        ))}
      </div>
      <SkeletonGrid items={site.wall.postsPerPage} />
    </SkeletonPage>
  );
}

function WallGridSkeleton() {
  return (
    <SkeletonPage label="Cargando publicaciones…">
      <SkeletonGrid items={site.wall.postsPerPage} />
    </SkeletonPage>
  );
}
