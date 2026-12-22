import type { ReactNode } from "react";
import { pageItems } from "@/lib/pagination";
import { PaginationNav } from "@/components/ui/PaginationNav";
import { PendingLink } from "@/components/ui/PendingNavigation";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

type Props = {
  /** Página actual (desde 1). */
  page: number;
  pageCount: number;
} & (
  | {
      /** Enlace de cada página, con los demás filtros ya incluidos. */
      hrefFor: (page: number) => string;
      onSelect?: never;
    }
  | {
      /** Sin cambiar la URL: para una lista que ya está en el navegador (ej: filtrada por un buscador). */
      onSelect: (page: number) => void;
      hrefFor?: never;
    }
);

const itemClass =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-semibold transition";

/**
 * Paginador: Anterior · 1 … 13 … 25 · Siguiente (`pageItems()`: hasta 5 páginas, todas). Con una sola página
 * no se muestra. Va justo después de la lista que pagina: al cambiar de página, lleva ahí la vista y el foco.
 * * Con `hrefFor`, cada página es un enlace y, dentro de `PendingNavigation`, el contenido muestra su esqueleto
 * * mientras carga; con `onSelect`, botones que cambian la página sin salir de ella.
 */
export function Pagination({ page, pageCount, hrefFor, onSelect }: Props) {
  if (pageCount <= 1) return null;

  const item = (target: number, label: string, className: string, content: ReactNode, current = false) =>
    hrefFor ? (
      <PendingLink
        key={label}
        data-page={target}
        href={hrefFor(target)}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        className={className}
      >
        {content}
      </PendingLink>
    ) : (
      <button
        key={label}
        data-page={target}
        type="button"
        onClick={() => onSelect(target)}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        className={className}
      >
        {content}
      </button>
    );

  return (
    <PaginationNav page={page}>
      {page > 1 ? (
        item(page - 1, "Página anterior", `${itemClass} hover:bg-surface`, <ChevronLeftIcon className="h-5 w-5" />)
      ) : (
        <span aria-hidden className={`${itemClass} opacity-40`}>
          <ChevronLeftIcon className="h-5 w-5" />
        </span>
      )}
      {pageItems(page, pageCount).map((n, i) =>
        n === "gap" ? (
          // * El salto no se toca ni se lee: el lector de pantalla ya oye qué páginas hay.
          <span key={`gap-${i}`} aria-hidden className="inline-flex h-11 w-6 items-center justify-center text-muted">
            …
          </span>
        ) : (
          item(
            n,
            `Página ${n}`,
            `${itemClass} ${n === page ? "bg-primary text-primary-foreground" : "hover:bg-surface"}`,
            n,
            n === page,
          )
        ),
      )}
      {page < pageCount ? (
        item(page + 1, "Página siguiente", `${itemClass} hover:bg-surface`, <ChevronRightIcon className="h-5 w-5" />)
      ) : (
        <span aria-hidden className={`${itemClass} opacity-40`}>
          <ChevronRightIcon className="h-5 w-5" />
        </span>
      )}
    </PaginationNav>
  );
}
