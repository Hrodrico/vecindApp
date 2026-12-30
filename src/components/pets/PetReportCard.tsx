"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { ImageAsset } from "@/types/content";
import type { ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { ImageLightbox } from "@/components/ui/ImageGallery";
import { PetReportActions } from "./PetReportActions";

export type PetReportItem = {
  id: string;
  /** "Gato suelto". */
  title: string;
  place: string;
  /** "Hoy, 09:15". */
  since: string;
  photo?: ImageAsset & { thumbSrc: string };
  /** El censo, ya filtrado por ese tipo. */
  censusHref: string;
};

type Props = {
  report: PetReportItem;
  /** Dónde anotarlo si no está en el censo; sin él, no se ofrece. */
  logbookHref?: string;
  /** Recibe `id`: ya no está ahí. */
  closeAction: ResultAction;
};

/** Lo que avisó un vecino, para la caseta: la busca en el censo, la anota en el libro o lo cierra. No dice quién fue. */
export function PetReportCard({ report, logbookHref, closeAction }: Props) {
  const [viewing, setViewing] = useState(false);
  const { id, title, place, since, photo, censusHref } = report;
  return (
    <article
      aria-labelledby={`aviso-vecino-${id}`}
      className="flex gap-4 rounded-2xl border border-border bg-background p-4"
    >
      {photo && (
        <button
          type="button"
          onClick={() => setViewing(true)}
          aria-label="Ver la foto del aviso"
          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface transition active:scale-95"
        >
          <Image src={photo.thumbSrc} alt={photo.alt} fill sizes="80px" unoptimized className="object-cover" />
        </button>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <h3 id={`aviso-vecino-${id}`} className="font-semibold text-balance">
          {title}
        </h3>
        <p className="text-sm break-words">{place}</p>
        <p className="text-sm text-muted">{since}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href={censusHref} className={buttonClass("primary", "sm")}>
            Buscarla en el censo
          </Link>
          <PetReportActions
            id={id}
            draft={{ text: `${title}. ${place}`, photo: photo?.src }}
            logbookHref={logbookHref}
            action={closeAction}
          />
        </div>
      </div>
      {photo && (
        <ImageLightbox
          images={[photo]}
          label={photo.alt}
          current={0}
          onChange={() => {}}
          open={viewing}
          onClose={() => setViewing(false)}
        />
      )}
    </article>
  );
}
