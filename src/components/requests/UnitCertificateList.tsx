"use client";

import { useState, useTransition } from "react";
import type { CertificateDownload } from "@/lib/certificates";
import { buttonClass } from "@/components/ui/button-styles";
import { DownloadIcon } from "@/components/ui/icons";
import { notify } from "@/components/ui/notify";
import { savePdf } from "./save-pdf";

export type UnitCertificateItem = {
  id: string;
  folio: number;
  /** Los nombres de las personas del certificado. */
  names: string[];
  purpose: string | null;
  /** "21/12/2026". */
  issuedLabel: string;
  expiresLabel: string;
};

type Props = {
  items: UnitCertificateItem[];
  /** Recibe `certificateId` y devuelve el mismo PDF. */
  action: (formData: FormData) => Promise<CertificateDownload>;
};

/**
 * Los certificados vigentes de la vivienda, para descargarlos otra vez en otro equipo (ej: lo bajó en el celular
 * y lo necesita en el computador): el mismo PDF, con su folio y su vigencia, sin emitir uno nuevo.
 */
export function UnitCertificateList({ items, action }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function download(id: string) {
    const data = new FormData();
    data.set("certificateId", id);
    setPendingId(id);
    startTransition(async () => {
      const result = await action(data);
      if (result.status === "success") {
        savePdf(result.fileName, result.base64);
        notify.success(result.message);
      } else notify.error(result.message);
      setPendingId(null);
    });
  }

  return (
    <ul aria-label="Certificados vigentes de tu vivienda" className="space-y-3">
      {items.map((item) => {
        const busy = pending && pendingId === item.id;
        return (
          <li
            key={item.id}
            className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 text-sm">
              <p className="text-base font-semibold">Folio {item.folio}</p>
              <p>{item.names.join(", ")}</p>
              {item.purpose && (
                <p className="text-muted">
                  <span className="font-semibold">Motivo: </span>
                  {item.purpose}
                </p>
              )}
              <p className="text-muted">
                <span className="font-semibold">Emitido: </span>
                {item.issuedLabel} · <span className="font-semibold">Vale hasta: </span>
                {item.expiresLabel}
              </p>
            </div>
            {/* * Nombre accesible con el folio: en la lista hay un "Descargar" por certificado. */}
            <button
              type="button"
              onClick={() => download(item.id)}
              disabled={pending}
              aria-label={`Descargar el folio ${item.folio}`}
              className={`${buttonClass("secondary", "sm")} w-full shrink-0 sm:w-auto`}
            >
              <DownloadIcon aria-hidden className="h-4 w-4 text-primary" />
              {busy ? "Preparando…" : "Descargar"}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
