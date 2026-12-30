import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { CommentIcon, PawIcon, PhoneIcon, WarningTriangleIcon } from "@/components/ui/icons";

export type PetNoticeItem = {
  id: string;
  /** La ficha; sin él (en la misma ficha), el título no enlaza. */
  href?: string;
  title: string;
  body: string;
  /** "Hoy, 09:15" para el personal; para la casa, solo el día. */
  since: string;
  photo?: { src: string; alt: string };
  /** "Ana Soto va en camino". */
  onWay?: string;
  /** Para la casa: lo que puede responder, la principal primero. */
  answers?: { value: string; label: string }[];
  /** Para el personal: de qué casa es, a quién llamar y cómo cerrarlo. */
  staff?: {
    unitLabel: string;
    contacts: { name: string; telHref?: string; whatsappHref?: string }[];
    closeLabel: string;
    /** Que no diga quién avisó. */
    reminder: string;
  };
};

type Props = {
  notice: PetNoticeItem;
  /** Recibe `id` y `answer`. */
  answerAction?: ResultAction;
  /** Recibe `id`. */
  closeAction?: ResultAction;
  /** 3 dentro de una sección con su propio título. */
  headingLevel?: 2 | 3;
};

/**
 * Aviso a la casa de una mascota. La casa lo ve en su inicio y en la ficha, y responde; el personal ve además a quién
 * llamar. Nunca dice quién avisó.
 */
export function PetNoticeCard({ notice, answerAction, closeAction, headingLevel = 2 }: Props) {
  const Heading = `h${headingLevel}` as const;
  const { id, href, title, body, since, photo, onWay, answers = [], staff } = notice;
  return (
    <article
      aria-labelledby={`aviso-mascota-${id}`}
      className="flex gap-4 rounded-2xl border border-accent-text/60 bg-[color-mix(in_oklab,var(--color-accent)_30%,var(--color-background))] p-4"
    >
      {href && (
        <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-background">
          {photo ? (
            <Image src={photo.src} alt={photo.alt} fill sizes="80px" unoptimized className="object-cover" />
          ) : (
            <PawIcon aria-hidden="true" className="absolute inset-0 m-auto h-9 w-9 text-muted" />
          )}
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <Heading id={`aviso-mascota-${id}`} className="flex items-start gap-2 font-semibold break-words">
          <WarningTriangleIcon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-accent-text" />
          {href ? (
            <Link href={href} className="min-w-0 underline-offset-2 hover:underline">
              {title}
            </Link>
          ) : (
            <span className="min-w-0">{title}</span>
          )}
        </Heading>
        <p className="text-sm">{staff ? `${staff.unitLabel} · ${since}` : since}</p>
        {body && <p className="text-sm break-words">{body}</p>}
        {onWay && <p className="text-sm font-semibold">{onWay}</p>}

        {answerAction && answers.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {answers.map((answer, index) => (
              <ActionForm key={answer.value} action={answerAction}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="answer" value={answer.value} />
                <button type="submit" className={buttonClass(index === 0 ? "primary" : "secondary", "sm")}>
                  {answer.label}
                </button>
              </ActionForm>
            ))}
          </div>
        )}

        {staff && (
          <>
            {staff.contacts.map((contact) => (
              <div key={contact.name} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{contact.name}</span>
                {contact.telHref && (
                  <a href={contact.telHref} className={buttonClass("secondary", "sm")}>
                    <PhoneIcon aria-hidden="true" className="h-4 w-4" />
                    Llamar <span className="sr-only">a {contact.name}</span>
                  </a>
                )}
                {contact.whatsappHref && (
                  <a
                    href={contact.whatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClass("secondary", "sm")}
                  >
                    <CommentIcon aria-hidden="true" className="h-4 w-4" />
                    WhatsApp <span className="sr-only">a {contact.name}</span>
                  </a>
                )}
                {!contact.telHref && <span>sin celular</span>}
              </div>
            ))}
            <p className="text-sm">{staff.reminder}</p>
            {closeAction && (
              <ActionForm action={closeAction}>
                <input type="hidden" name="id" value={id} />
                <button type="submit" className={buttonClass("primary", "sm")}>
                  {staff.closeLabel}
                </button>
              </ActionForm>
            )}
          </>
        )}
      </div>
    </article>
  );
}
