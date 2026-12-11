import Image from "next/image";
import Link from "next/link";
import { ChevronRightIcon, PawIcon } from "@/components/ui/icons";
import { ExteriorChip } from "@/components/residents/ExteriorChip";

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
  lost: boolean;
};

type Props = { pet: PetCardItem };

/**
 * Una mascota en un listado: foto, nombre, especie, sexo y edad y, en el censo, su vivienda. Toda la tarjeta abre la
 * ficha. Mide lo mismo con o sin vivienda, para que la grilla quede pareja.
 */
export function PetCard({ pet }: Props) {
  return (
    <Link
      href={pet.href}
      className="flex h-24 items-center gap-3 rounded-2xl border border-border bg-background p-3 transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:-translate-y-0.5 motion-reduce:transform-none"
    >
      <span className="relative h-18 w-18 shrink-0 overflow-hidden rounded-xl bg-surface">
        {pet.photo ? (
          <Image src={pet.photo.src} alt={pet.photo.alt} fill sizes="72px" unoptimized className="object-cover" />
        ) : (
          <PawIcon aria-hidden="true" className="absolute inset-0 m-auto h-8 w-8 text-muted" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{pet.name}</span>
          {pet.lost && (
            <span className="shrink-0 rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-danger-foreground">
              Perdida
            </span>
          )}
        </span>
        <span className="block truncate text-sm text-muted">{pet.summary}</span>
        {pet.unitLabel && (
          <span className="flex min-w-0 items-center gap-2 text-sm text-muted">
            <span className="truncate">{pet.unitLabel}</span>
            {pet.exterior && <ExteriorChip size="xs" />}
          </span>
        )}
      </span>
      <ChevronRightIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}
