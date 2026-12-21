"use client";

import { useState } from "react";
import { matchesExactNumbers, normalizeSearch, searchWords } from "@/lib/search";
import { EmptyState } from "@/components/ui/EmptyState";
import { FileTextIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";

export type IssuedCertificateItem = {
  id: string;
  folio: number;
  unitLabel: string;
  /** "Ana Soto, RUT 12.345.678-5", una por persona. */
  people: string[];
  purpose: string | null;
  requestedBy: string | null;
  /** "21/12/2026". */
  issuedLabel: string;
  expiresLabel: string;
  valid: boolean;
};

type Props = { items: IssuedCertificateItem[] };

/**
 * Registro de los certificados emitidos en PDF: folio, para quién, quién lo descargó y hasta cuándo vale.
 * * Se busca por vivienda, con el número exacto: la Casa 4 no trae la 14 ni la 40.
 */
export function IssuedCertificateList({ items }: Props) {
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const shown = items.filter((item) => matchesExactNumbers(normalizeSearch(item.unitLabel), words));

  if (!items.length)
    return (
      <EmptyState
        size="compact"
        icon={<FileTextIcon />}
        title="Aún no se emite ninguno"
        description="Cada certificado que un vecino descargue quedará aquí, con su folio."
      />
    );
  return (
    <div className="space-y-3">
      <SearchField id="buscar-certificados" label="Buscar por vivienda" value={query} onChange={setQuery} />
      {shown.length ? (
        <CertificateItems items={shown} />
      ) : (
        <EmptyState size="compact" icon={<FileTextIcon />} title="Ningún certificado de esa vivienda" />
      )}
    </div>
  );
}

function CertificateItems({ items }: Props) {
  return (
    <ul aria-label="Certificados emitidos" className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="rounded-2xl border border-border bg-background p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold">
              Folio {item.folio} · {item.unitLabel}
            </p>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${item.valid ? "bg-success text-success-foreground" : "bg-surface text-muted"}`}
            >
              {item.valid ? "Vigente" : "Vencido"}
            </span>
          </div>
          <ul className="mt-1 text-sm">
            {item.people.map((person) => (
              <li key={person}>{person}</li>
            ))}
          </ul>
          <dl className="mt-2 grid gap-x-4 gap-y-0.5 text-sm text-muted sm:grid-cols-2">
            {item.purpose && (
              <div className="sm:col-span-2">
                <dt className="inline font-semibold">Motivo: </dt>
                <dd className="inline">{item.purpose}</dd>
              </div>
            )}
            <div>
              <dt className="inline font-semibold">Emitido: </dt>
              <dd className="inline">
                {item.issuedLabel}
                {item.requestedBy && ` por ${item.requestedBy}`}
              </dd>
            </div>
            <div>
              <dt className="inline font-semibold">Vale hasta: </dt>
              <dd className="inline">{item.expiresLabel}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}
