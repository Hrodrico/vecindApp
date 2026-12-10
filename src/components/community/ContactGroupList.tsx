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
  const columns = splitColumns(groups);
  return (
    /**
     * * Dos columnas tipo mosaico: cada grupo mide lo que trae (en una grilla, uno de un contacto quedaba con un hueco
     * * al lado de uno de cuatro) y el último de cada columna se estira para que ambas terminen en la misma línea.
     */
    <div className="grid gap-3 sm:grid-cols-2">
      {columns.map((column, index) => (
        <div key={index} className="flex flex-col gap-3">
          {column.map((group) => (
            <ContactGroupCard key={group.id} group={group} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Alto aproximado de un grupo, en filas: título, sus accesos y cada contacto (con los suyos). */
function groupWeight(group: ContactGroup): number {
  const actions = (contact: { phone?: string; email?: string }) => (contact.phone || contact.email ? 1 : 0);
  return 1 + actions(group) + group.contacts.reduce((sum, contact) => sum + 1 + actions(contact), 0);
}

/** Reparte los grupos en dos columnas parejas, sin cambiar su orden: la primera se lee entera antes que la segunda. */
export function splitColumns(groups: ContactGroup[]): ContactGroup[][] {
  if (groups.length < 2) return [groups];
  const weights = groups.map(groupWeight);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let best = 1;
  let left = 0;
  let bestDiff = Infinity;
  for (let i = 1; i < groups.length; i++) {
    left += weights[i - 1];
    const diff = Math.abs(total - 2 * left);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return [groups.slice(0, best), groups.slice(best)];
}

function ContactGroupCard({ group }: { group: ContactGroup }) {
  return (
    <section
      aria-labelledby={`grupo-${group.id}`}
      className="rounded-2xl border border-border bg-background p-4 last:flex-1"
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
                <p className="text-sm text-muted">{[contact.role, contact.unitLabel].filter(Boolean).join(" · ")}</p>
              )}
              <ContactActions name={contact.name} phone={contact.phone} email={contact.email} />
            </li>
          ))}
        </ul>
      )}
    </section>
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
