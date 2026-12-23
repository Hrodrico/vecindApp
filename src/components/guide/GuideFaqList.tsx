"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChevronDownIcon, SearchIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";
import { matchesSearch, searchWords } from "@/lib/search";

export type GuideFaqItem = {
  id: string;
  topic: string;
  question: string;
  answer: string;
  href?: string;
  linkText?: string;
  /** Tema, pregunta y respuesta sin tildes ni mayúsculas (`normalizeSearch`). */
  searchText: string;
  /** Se ve de entrada; el resto, tras "Ver todas las preguntas". */
  featured: boolean;
};

type Props = {
  items: GuideFaqItem[];
};

/**
 * Preguntas frecuentes de la guía, con un buscador arriba: cada una es un `<details>` nativo (sin JavaScript para
 * abrirla y el buscar del navegador encuentra las cerradas). Se pueden abrir varias a la vez para comparar. Mientras
 * se busca, las que coinciden se muestran abiertas, para leer la respuesta sin otro toque. De entrada solo se ven las
 * más consultadas, sin temas; "Ver todas las preguntas" las muestra todas agrupadas por tema. El buscador busca en todas.
 */
export function GuideFaqList({ items }: Props) {
  const headingId = useId();
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const searching = words.length > 0;
  const [showAll, setShowAll] = useState(false);
  const found = items.filter((item) => matchesSearch(item.searchText, words));
  const grouped = searching || showAll;
  const topics = [...new Set(found.map(({ topic }) => topic))];
  const hidden = items.filter((item) => !item.featured).length;

  const faq = (item: GuideFaqItem) => (
    // * Al empezar o dejar de buscar, se vuelve a montar para abrir (o cerrar) las encontradas.
    <details key={`${item.id}-${searching}`} open={searching || undefined} className="group/faq">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        {/* * El chevron junto a la pregunta, no al otro extremo: con lupa de pantalla se ve igual. */}
        <ChevronDownIcon
          aria-hidden
          className="h-5 w-5 shrink-0 -rotate-90 text-muted transition-transform duration-200 group-open/faq:rotate-0 motion-reduce:transition-none"
        />
        <span>{item.question}</span>
      </summary>
      <div className="space-y-2 px-4 pb-4 pl-12 text-sm">
        <p>{item.answer}</p>
        {item.href && item.linkText && (
          <Link
            href={item.href}
            className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline"
          >
            {item.linkText}
          </Link>
        )}
      </div>
    </details>
  );
  const box = "divide-y divide-border rounded-2xl border border-border";

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className="text-xl font-semibold">
        Preguntas frecuentes
      </h2>
      <SearchField
        id={`${headingId}-buscar`}
        label="Buscar en las preguntas frecuentes"
        placeholder="Ej: código, reserva, encomienda"
        value={query}
        onChange={setQuery}
      />
      {found.length === 0 ? (
        <EmptyState
          size="compact"
          icon={<SearchIcon />}
          title="Ninguna pregunta coincide"
          description="Prueba con otra palabra o revisa la guía más abajo."
        />
      ) : grouped ? (
        <div className="space-y-5">
          {topics.map((topic) => (
            <div key={topic} className="space-y-2">
              <h3 className="text-sm font-semibold tracking-wide text-muted uppercase">{topic}</h3>
              <div className={box}>{found.filter((item) => item.topic === topic).map(faq)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className={box}>{items.filter((item) => item.featured).map(faq)}</div>
      )}
      {!searching && hidden > 0 && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
          className={buttonClass("secondary", "sm")}
        >
          {showAll ? "Ver menos preguntas" : `Ver todas las preguntas (${items.length})`}
          <ChevronDownIcon
            aria-hidden
            className={`h-4 w-4 transition-transform motion-reduce:transition-none ${showAll ? "rotate-180" : ""}`}
          />
        </button>
      )}
    </section>
  );
}
