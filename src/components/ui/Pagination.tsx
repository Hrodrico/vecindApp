import { PendingLink } from "@/components/ui/PendingNavigation";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

type Props = {
  /** Página actual (desde 1). */
  page: number;
  pageCount: number;
  /** Enlace de cada página, con los demás filtros ya incluidos. */
  hrefFor: (page: number) => string;
};

const itemClass =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-semibold transition";

/**
 * Paginador: Anterior · 1 2 3 · Siguiente. Con una sola página no se muestra.
 * * Dentro de `PendingNavigation`, el contenido muestra su esqueleto mientras carga la página elegida.
 */
export function Pagination({ page, pageCount, hrefFor }: Props) {
  if (pageCount <= 1) return null;
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1);

  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-center gap-1">
      {page > 1 ? (
        <PendingLink href={hrefFor(page - 1)} aria-label="Página anterior" className={`${itemClass} hover:bg-surface`}>
          <ChevronLeftIcon className="h-5 w-5" />
        </PendingLink>
      ) : (
        <span aria-hidden className={`${itemClass} opacity-40`}>
          <ChevronLeftIcon className="h-5 w-5" />
        </span>
      )}
      {pages.map((n) => (
        <PendingLink
          key={n}
          href={hrefFor(n)}
          aria-label={`Página ${n}`}
          aria-current={n === page ? "page" : undefined}
          className={`${itemClass} ${n === page ? "bg-primary text-primary-foreground" : "hover:bg-surface"}`}
        >
          {n}
        </PendingLink>
      ))}
      {page < pageCount ? (
        <PendingLink href={hrefFor(page + 1)} aria-label="Página siguiente" className={`${itemClass} hover:bg-surface`}>
          <ChevronRightIcon className="h-5 w-5" />
        </PendingLink>
      ) : (
        <span aria-hidden className={`${itemClass} opacity-40`}>
          <ChevronRightIcon className="h-5 w-5" />
        </span>
      )}
    </nav>
  );
}
