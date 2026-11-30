import type { ReactNode } from "react";
import type { ContactGroup } from "@/types/content";
import { telHref, whatsappHref } from "@/lib/contact";
import { MailIcon, PhoneIcon } from "@/components/ui/icons";

type Props = {
  groups: ContactGroup[];
};

/** Directorio de contactos por grupo, con accesos para llamar, escribir por WhatsApp o por correo. */
export function ContactGroupList({ groups }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {groups.map((group) => (
        <section
          key={group.id}
          aria-labelledby={`grupo-${group.id}`}
          className="rounded-2xl border border-border bg-background p-4"
        >
          <h3 id={`grupo-${group.id}`} className="font-semibold">
            {group.title}
          </h3>
          <ContactActions
            name={group.title}
            phone={group.phone}
            email={group.email}
          />
          {group.contacts.length > 0 && (
            <ul className="mt-3 divide-y divide-border">
              {group.contacts.map((contact) => (
                <li
                  key={`${contact.name}-${contact.role ?? ""}`}
                  className="py-2.5 first:pt-0 last:pb-0"
                >
                  <p className="font-medium">{contact.name}</p>
                  {(contact.role || contact.unitLabel) && (
                    <p className="text-sm text-muted">
                      {[contact.role, contact.unitLabel]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  <ContactActions
                    name={contact.name}
                    phone={contact.phone}
                    email={contact.email}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function ContactActions({
  name,
  phone,
  email,
}: {
  name: string;
  phone?: string;
  email?: string;
}) {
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
      className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-medium transition hover:border-primary active:scale-95 motion-reduce:active:scale-100"
    >
      {icon && <span aria-hidden>{icon}</span>}
      {children}
    </a>
  );
}
