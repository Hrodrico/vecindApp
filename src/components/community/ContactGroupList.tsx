import type { ReactNode } from "react";
import type { ContactGroup } from "@/types/content";
import { telHref, whatsappHref } from "@/lib/contact";
import { CommentIcon, MailIcon, PhoneIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/button-styles";

type Props = {
  groups: ContactGroup[];
};

/** Directorio de contactos por grupo, con accesos para llamar, escribir por WhatsApp o por correo. */
export function ContactGroupList({ groups }: Props) {
  return (
    // * Columnas tipo mosaico: cada grupo mide lo que trae (en una grilla, uno de un contacto quedaba con un hueco al lado de uno de cuatro).
    <div className="-mb-3 gap-3 sm:columns-2">
      {groups.map((group) => (
        <section
          key={group.id}
          aria-labelledby={`grupo-${group.id}`}
          className="mb-3 break-inside-avoid rounded-2xl border border-border bg-background p-4"
        >
          <h3 id={`grupo-${group.id}`} className="font-semibold">
            {group.title}
          </h3>
          <ContactActions name={group.title} phone={group.phone} email={group.email} />
          {group.contacts.length > 0 && (
            <ul className="mt-3 divide-y divide-border">
              {group.contacts.map((contact) => (
                <li key={contact.id} className="py-2.5 first:pt-0 last:pb-0">
                  <p className="font-medium">{contact.name}</p>
                  {(contact.role || contact.unitLabel) && (
                    <p className="text-sm text-muted">
                      {[contact.role, contact.unitLabel].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  <ContactActions name={contact.name} phone={contact.phone} email={contact.email} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function ContactActions({ name, phone, email }: { name: string; phone?: string; email?: string }) {
  if (!phone && !email) return null;
  return (
    <>
      {/* * El correo va como texto aparte: dentro de un botón, uno largo se corta en mitad de palabra. */}
      {email && <p className="mt-1 text-sm break-all text-muted">{email}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {phone && (
          <>
            <ActionLink
              href={telHref(phone)}
              label={`Llamar a ${name}: ${phone}`}
              icon={<PhoneIcon className="h-4 w-4" />}
            >
              {phone}
            </ActionLink>
            <ActionLink
              href={whatsappHref(phone)}
              label={`WhatsApp a ${name}`}
              icon={<CommentIcon className="h-4 w-4" />}
              external
            >
              WhatsApp
            </ActionLink>
          </>
        )}
        {email && (
          <ActionLink
            href={`mailto:${email}`}
            label={`Escribir a ${name}: ${email}`}
            icon={<MailIcon className="h-4 w-4" />}
          >
            Correo
          </ActionLink>
        )}
      </div>
    </>
  );
}

function ActionLink({
  href,
  label,
  icon,
  external = false,
  children,
}: {
  href: string;
  label: string;
  icon?: ReactNode;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`${buttonClass("secondary", "sm")} min-w-0`}
    >
      {icon && (
        <span aria-hidden className="text-primary">
          {icon}
        </span>
      )}
      {children}
    </a>
  );
}
