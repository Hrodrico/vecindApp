import Image from "next/image";
import Link from "next/link";
import { telHref, whatsappHref } from "@/lib/contact";
import { buttonClass } from "@/components/ui/button-styles";
import { CloseIcon, CommentIcon, PawIcon, PhoneIcon, WarningTriangleIcon } from "@/components/ui/icons";

export type LostPetItem = {
  id: string;
  href: string;
  name: string;
  /** "Perro · Hembra · 4 años". */
  summary: string;
  unitLabel: string;
  photo?: { src: string; alt: string };
  note?: string;
  /** "Hoy, 09:15" o "12/12/2026". */
  since: string;
  contact?: { name: string; phone?: string };
};

type Props = {
  pet: LostPetItem;
  /** Ocultar el aviso en el inicio (recibe `id`); sin ella, no se puede cerrar (ej: en la ficha). */
  dismissAction?: (formData: FormData) => Promise<void>;
};

/**
 * Aviso de una mascota perdida en el inicio, con el amarillo de las advertencias (`Alert` warning): foto, señas y a
 * quién avisar. Cada persona lo cierra con la X si no le interesa; la campana sigue llevando a la ficha mientras siga
 * perdida.
 */
export function LostPetNotice({ pet, dismissAction }: Props) {
  return (
    <article
      aria-labelledby={`perdida-${pet.id}`}
      className="relative flex flex-wrap gap-4 rounded-2xl border border-accent-text/60 bg-[color-mix(in_oklab,var(--color-accent)_30%,var(--color-background))] p-4"
    >
      <span className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-background sm:h-28 sm:w-28">
        {pet.photo ? (
          <Image src={pet.photo.src} alt={pet.photo.alt} fill sizes="112px" unoptimized className="object-cover" />
        ) : (
          <PawIcon aria-hidden="true" className="absolute inset-0 m-auto h-10 w-10 text-muted" />
        )}
      </span>
      {/* * Con letra muy grande no cabe junto a la foto: baja. */}
      <div className="min-w-0 flex-1 basis-32 space-y-1 pr-8">
        <h2 id={`perdida-${pet.id}`} className="flex items-start gap-2 font-semibold">
          <WarningTriangleIcon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-accent-text" />
          <Link href={pet.href} className="min-w-0 underline-offset-2 hover:underline">
            Se perdió {pet.name}
          </Link>
        </h2>
        <p className="text-sm">
          {pet.summary} · {pet.unitLabel} · desde {pet.since}
        </p>
        {pet.note && <p className="text-sm">{pet.note}</p>}
        <p className="text-sm">
          {pet.contact
            ? `Si la ves, avisa a ${pet.contact.name} o a la conserjería.`
            : "Si la ves, avisa a la conserjería."}
        </p>
        {pet.contact?.phone && (
          <div className="flex flex-wrap gap-2 pt-1">
            <a href={telHref(pet.contact.phone)} className={buttonClass("secondary", "sm")}>
              <PhoneIcon aria-hidden="true" className="h-4 w-4" />
              Llamar
            </a>
            <a
              href={whatsappHref(pet.contact.phone)}
              target="_blank"
              rel="noreferrer"
              className={buttonClass("secondary", "sm")}
            >
              <CommentIcon aria-hidden="true" className="h-4 w-4" />
              WhatsApp
            </a>
          </div>
        )}
      </div>
      {dismissAction && (
        <form action={dismissAction} className="absolute top-2 right-2">
          <input type="hidden" name="id" value={pet.id} />
          <button
            type="submit"
            aria-label={`Ocultar el aviso de ${pet.name}`}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-background hover:text-foreground"
          >
            <CloseIcon aria-hidden="true" className="h-5 w-5" />
          </button>
        </form>
      )}
    </article>
  );
}
