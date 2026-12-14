import { Fragment } from "react";
import { CommentIcon, PhoneIcon } from "@/components/ui/icons";
import { noPhoneText } from "@/lib/intercom";
import { buttonClass } from "@/components/ui/button-styles";
import { SharePhotoButton } from "./SharePhotoButton";
import type { ParcelContact } from "./types";

/**
 * Avisar por WhatsApp con el mensaje ya escrito: la app no lo envía, lo decide el conserje (llega también a quien no
 * la usa). Si hay foto, también se puede enviar con ella. Sin celular, queda el citófono, si el condominio lo usa.
 */
export function ContactButtons({
  contacts,
  photoSrc,
  intercom = false,
}: {
  contacts: ParcelContact[];
  photoSrc?: string;
  intercom?: boolean;
}) {
  const named = contacts.length > 1;
  return contacts.map((contact) =>
    contact.whatsappHref ? (
      <Fragment key={contact.name}>
        <a href={contact.whatsappHref} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
          <CommentIcon aria-hidden className="h-4 w-4 shrink-0 text-primary" />
          {named ? `WhatsApp a ${contact.name}` : "Avisar por WhatsApp"}
        </a>
        {photoSrc && (
          <SharePhotoButton src={photoSrc} message={contact.message} name={named ? contact.name : undefined} />
        )}
      </Fragment>
    ) : (
      <p key={contact.name} className="flex min-h-11 items-center gap-2 text-sm text-muted">
        <PhoneIcon aria-hidden className="h-4 w-4 shrink-0" />
        {named ? `${contact.name}, sin celular` : "Sin celular"}: {noPhoneText(intercom)}.
      </p>
    ),
  );
}
