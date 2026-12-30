"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { ImageAsset } from "@/types/content";
import { ExteriorChip } from "@/components/residents/ExteriorChip";
import { ImageLightbox } from "@/components/ui/ImageGallery";
import { ChevronRightIcon, ExpandIcon, PawIcon } from "@/components/ui/icons";

export type PetCardItem = {
  id: string;
  href: string;
  name: string;
  /** "Perro · Macho · 3 años". */
  summary: string;
  /** Solo en el censo de todo el condominio. */
  unitLabel?: string;
  /** Su casa da a la calle: en el censo, para saber si anda dentro del condominio o afuera. */
  exterior?: boolean;
  /** Miniatura de la foto principal. */
  photo?: { src: string; alt: string };
  /** Fotos completas, la principal primero: tocar la miniatura las agranda sin abrir la ficha. */
  photos?: ImageAsset[];
  lost: boolean;
  /** Con un aviso abierto a su casa (solo lo ve el personal en el censo). */
  notice?: boolean;
};

type Props = { pet: PetCardItem };

/**
 * Una mascota en un listado: foto, nombre, especie, sexo y edad y, en el censo, su vivienda. La foto se agranda
 * al tocarla (vista rápida) y el resto de la tarjeta abre la ficha. Mide lo mismo con o sin vivienda, para que la
 * grilla quede pareja.
 */
export function PetCard({ pet }: Props) {
  const [viewing, setViewing] = useState<number | null>(null);
  const photos = pet.photos ?? [];
  const canExpand = Boolean(pet.photo) && photos.length > 0;

  const thumb = (
    <span className="relative block h-18 w-18 shrink-0 overflow-hidden rounded-xl bg-surface">
      {pet.photo ? (
        <Image src={pet.photo.src} alt={pet.photo.alt} fill sizes="72px" unoptimized className="object-cover" />
      ) : (
        <PawIcon aria-hidden="true" className="absolute inset-0 m-auto h-8 w-8 text-muted" />
      )}
    </span>
  );

  return (
    <div className="relative flex h-24 items-center gap-3 rounded-2xl border border-border bg-background p-3 transition focus-within:-translate-y-0.5 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transform-none">
      {canExpand ? (
        /* * Sobre el enlace que cubre la tarjeta (z-10): tocar la foto la agranda sin abrir la ficha. */
        <button
          type="button"
          onClick={() => setViewing(0)}
          aria-label={`Ver la foto de ${pet.name}`}
          className="group relative z-10 shrink-0 rounded-xl transition active:scale-95"
        >
          {thumb}
          {/**
           * * El ícono de expandir de la galería: en el celular siempre (sin mouse, no hay otra pista); con mouse,
           * * solo al pasarlo o con el teclado, para no tapar a la mascota.
           */}
          <span
            aria-hidden="true"
            className="absolute right-1 bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/85 text-foreground shadow transition group-hover:bg-background pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-visible:opacity-100"
          >
            <ExpandIcon className="h-3.5 w-3.5" />
          </span>
        </button>
      ) : (
        thumb
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          {/* * El enlace se estira a toda la tarjeta con su ::after; su nombre accesible es el nombre y el resumen. */}
          <Link href={pet.href} className="truncate font-semibold after:absolute after:inset-0 after:rounded-2xl">
            {pet.name}
            <span className="sr-only">. {pet.summary}</span>
          </Link>
          {pet.lost && (
            <span className="shrink-0 rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-danger-foreground">
              Perdida
            </span>
          )}
          {pet.notice && !pet.lost && (
            <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
              Con aviso
            </span>
          )}
        </span>
        <span aria-hidden="true" className="block truncate text-sm text-muted">
          {pet.summary}
        </span>
        {pet.unitLabel && (
          <span className="flex min-w-0 items-center gap-2 text-sm text-muted">
            <span className="truncate">{pet.unitLabel}</span>
            {pet.exterior && <ExteriorChip size="xs" />}
          </span>
        )}
      </span>
      <ChevronRightIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-muted" />
      {canExpand && (
        <ImageLightbox
          images={photos}
          label={`Fotos de ${pet.name}`}
          current={viewing ?? 0}
          onChange={setViewing}
          open={viewing !== null}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
