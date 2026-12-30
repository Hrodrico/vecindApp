import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getWallPosts, getWallTags } from "@/lib/data";
import { mutedMessage } from "@/lib/residents";
import { ADMIN_HREF, moduleHrefs, UPCOMING_EVENT_HREF, WALL_TAGS_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { PAGE_SIZE, pageCount, parsePage } from "@/lib/pagination";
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
import { PageTools } from "@/components/ui/PageTools";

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
        {can(resident, "modules:manage") && (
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
  const perPage = PAGE_SIZE.grid;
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
  const publisher = can(resident, "wall:publish");
  // * Filtro: las etiquetas activas y la que se está viendo, aunque esté desactivada.
  const filterTags = tags.filter((t) => t.active || t.id === tag?.id);

  return (
    <>
      {publisher && (
        <>
          {/* * Lo que maneja quien publica, aparte del formulario: se usa de vez en cuando. */}
          <PageTools
            label="Herramientas del muro"
            items={[
              { href: WALL_TAGS_HREF, label: "Etiquetas", icon: <TagIcon /> },
              { href: UPCOMING_EVENT_HREF, label: "Próximo evento", icon: <CalendarIcon /> },
            ]}
          />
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
              {wallPostTileItems(posts, tags, now).map((item, index) => (
                <li key={item.id}>
                  <WallPostTile
                    item={item}
                    priority={index === 0}
                    likeAction={mutedMessage(resident) ? undefined : setWallLikeAction}
                  />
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
      <SkeletonGrid items={PAGE_SIZE.grid} />
    </SkeletonPage>
  );
}

function WallGridSkeleton() {
  return (
    <SkeletonPage label="Cargando publicaciones…">
      <SkeletonGrid items={PAGE_SIZE.grid} />
    </SkeletonPage>
  );
}
