import type { ReactNode } from "react";
import type { CommunityDirectory, Contact, ContactGroup } from "@/types/content";
import { ActionForm } from "@/components/ui/ActionForm";
import { PencilIcon, PlusIcon, UsersIcon } from "@/components/ui/icons";
import { ReorderList } from "@/components/ui/ReorderList";
import { stripRichText } from "@/lib/rich-text";
import { DirectoryForm } from "./DirectoryForm";
import type { DirectoryActions, DirectoryField } from "./types";
import { EmptyState } from "@/components/ui/EmptyState";
import { buttonClass } from "@/components/ui/button-styles";
import { ClosingDetails } from "@/components/ui/CloseOnSuccess";

type Props = {
  directory: CommunityDirectory;
  /** `full`: administración y super administrador. `basic`: el comité, solo lo simple. */
  access: "full" | "basic";
  /** Clave del grupo cuyo correo recibe la copia de las solicitudes (no se borra). */
  committeeKey: string;
  actions: DirectoryActions;
};

const card = "rounded-2xl border border-border bg-background p-4";
/** Texto de una fila con su botón de editar a la derecha: deja el espacio del botón (solo el lápiz en el celular). */
const rowText = "min-h-11 pr-14 sm:pr-40";
const summaryClass = `${buttonClass("secondary", "sm")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`;
const dangerButton =
  "min-h-11 rounded-full border border-danger px-4 text-sm font-semibold text-danger transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none not-disabled:hover:bg-danger not-disabled:hover:text-danger-foreground";

/**
 * Editor del directorio de Comunidad. Con `full` se edita todo; con `basic` (el comité, si la
 * administración lo habilitó) solo teléfonos, cargo y vivienda de los contactos, su orden y el texto de
 * la información útil: la cuenta bancaria, los correos, los enlaces y quién está en cada grupo no aparecen.
 * Cada edición se abre en su panel (`<details>`), así funciona sin JavaScript.
 */
export function DirectoryEditor({ directory, access, committeeKey, actions }: Props) {
  const full = access === "full";
  return (
    <div className="space-y-8">
      <section aria-labelledby="directorio-contactos" className="space-y-3">
        <h2 id="directorio-contactos" className="text-lg font-semibold">
          Contactos
        </h2>
        {directory.groups.length === 0 && (
          <EmptyState
            size="compact"
            icon={<UsersIcon />}
            title="Aún no hay grupos en el directorio"
            description="Los grupos (ej: Comité, Conserjería) ordenan los contactos que ven los vecinos."
          />
        )}
        {directory.groups.map((group) => (
          <GroupCard
            key={group.id}
            group={group}
            full={full}
            committee={group.key === committeeKey}
            actions={actions}
          />
        ))}
        {full && (
          <Panel label="Agregar grupo" kind="add">
            <DirectoryForm
              action={actions.saveGroup}
              idPrefix="nuevo-grupo"
              fields={groupFields()}
              submitLabel="Agregar grupo"
            />
          </Panel>
        )}
      </section>

      {full && (
        <section aria-labelledby="directorio-cuenta" className="space-y-3">
          <h2 id="directorio-cuenta" className="text-lg font-semibold">
            Cuenta del condominio
          </h2>
          {/* * Con cuenta, el botón de editar va sobre la fila y el panel abierto trae su margen: sin space-y, que dejaba más espacio abajo. */}
          <div className={`${card} relative ${directory.bankAccount ? "" : "space-y-3"}`}>
            {directory.bankAccount ? (
              <p className={`${rowText} text-sm text-muted`}>
                {directory.bankAccount.bank} · {directory.bankAccount.accountType} N°{" "}
                {directory.bankAccount.accountNumber} · {directory.bankAccount.holder}
              </p>
            ) : (
              <p className="text-sm text-muted">Sin cuenta cargada.</p>
            )}
            <Panel
              label={directory.bankAccount ? "Editar cuenta" : "Agregar cuenta"}
              kind={directory.bankAccount ? "edit" : "add"}
              position="top-4 right-4"
            >
              <p className="mb-3 text-sm font-medium text-danger">
                Revisa bien cada dato: los vecinos transfieren a esta cuenta.
              </p>
              <DirectoryForm
                action={actions.saveBankAccount}
                idPrefix="cuenta"
                submitLabel="Guardar cuenta"
                fields={[
                  { name: "holder", label: "Titular", value: directory.bankAccount?.holder, maxLength: 120 },
                  {
                    name: "taxId",
                    label: "RUT del titular",
                    value: directory.bankAccount?.taxId,
                    rut: true,
                    placeholder: "12.345.678-5",
                  },
                  { name: "bank", label: "Banco", value: directory.bankAccount?.bank, maxLength: 60 },
                  {
                    name: "accountType",
                    label: "Tipo de cuenta",
                    value: directory.bankAccount?.accountType,
                    placeholder: "Cuenta corriente",
                    maxLength: 60,
                  },
                  {
                    name: "accountNumber",
                    label: "Número de cuenta",
                    value: directory.bankAccount?.accountNumber,
                    maxLength: 40,
                  },
                ]}
              />
            </Panel>
          </div>
        </section>
      )}

      {full && (
        <section aria-labelledby="directorio-enlaces" className="space-y-3">
          <h2 id="directorio-enlaces" className="text-lg font-semibold">
            Documentos y formularios
          </h2>
          {directory.links.length > 0 && (
            <ul className={`${card} divide-y divide-border py-0`}>
              {directory.links.map((link) => (
                <li key={link.id} className="relative space-y-2 py-3">
                  <div className={rowText}>
                    <p className="font-medium">{link.label}</p>
                    <p className="text-sm break-all text-muted">{link.url}</p>
                  </div>
                  <Panel label="Editar" name={link.label} kind="edit" position="top-3 right-0">
                    <DirectoryForm
                      action={actions.saveLink}
                      hidden={{ id: link.id }}
                      idPrefix={`enlace-${link.id}`}
                      fields={linkFields(link)}
                      submitLabel="Guardar enlace"
                    />
                    <DeleteButton action={actions.deleteLink} id={link.id} label="Borrar enlace" name={link.label} />
                  </Panel>
                </li>
              ))}
            </ul>
          )}
          <Panel label="Agregar enlace" kind="add">
            <DirectoryForm
              action={actions.saveLink}
              idPrefix="nuevo-enlace"
              fields={linkFields()}
              submitLabel="Agregar enlace"
            />
          </Panel>
        </section>
      )}

      <section aria-labelledby="directorio-info" className="space-y-3">
        <h2 id="directorio-info" className="text-lg font-semibold">
          Información útil
        </h2>
        {directory.notes.length > 0 && (
          <ul className={`${card} divide-y divide-border py-0`}>
            {directory.notes.map((note) => (
              <li key={note.id} className="relative space-y-2 py-3">
                <div className={rowText}>
                  <p className="font-medium">{note.title}</p>
                  <p className="line-clamp-3 text-sm whitespace-pre-line text-muted">{stripRichText(note.text)}</p>
                </div>
                <Panel label="Editar" name={note.title} kind="edit" position="top-3 right-0">
                  <DirectoryForm
                    action={actions.saveNote}
                    hidden={{ id: note.id }}
                    idPrefix={`nota-${note.id}`}
                    fields={full ? noteFields(note) : [noteTextField(note.text)]}
                    submitLabel="Guardar"
                  />
                  {full && <DeleteButton action={actions.deleteNote} id={note.id} label="Borrar" name={note.title} />}
                </Panel>
              </li>
            ))}
          </ul>
        )}
        {full && (
          <Panel label="Agregar información" kind="add">
            <DirectoryForm
              action={actions.saveNote}
              idPrefix="nueva-nota"
              fields={noteFields()}
              submitLabel="Agregar información"
            />
          </Panel>
        )}
      </section>
    </div>
  );
}

function ContactSummary({ contact }: { contact: Contact }) {
  return (
    <div className="min-h-11">
      <p className="font-medium">{contact.name}</p>
      {(contact.role || contact.unitLabel) && (
        <p className="text-sm text-muted">{[contact.role, contact.unitLabel].filter(Boolean).join(" · ")}</p>
      )}
      {(contact.phone || contact.email) && (
        <p className="text-sm break-all text-muted">{[contact.phone, contact.email].filter(Boolean).join(" · ")}</p>
      )}
    </div>
  );
}

function GroupCard({
  group,
  full,
  committee,
  actions,
}: {
  group: ContactGroup;
  full: boolean;
  committee: boolean;
  actions: DirectoryActions;
}) {
  return (
    <section aria-labelledby={`grupo-${group.id}`} className={`${card} relative space-y-3`}>
      <div className={rowText}>
        <h3 id={`grupo-${group.id}`} className="font-semibold">
          {group.title}
        </h3>
        {(group.email || group.phone) && (
          <p className="text-sm break-all text-muted">{[group.phone, group.email].filter(Boolean).join(" · ")}</p>
        )}
        {committee && (
          <p className="text-sm text-muted">Su correo recibe la copia de las solicitudes, si está encendida.</p>
        )}
        {group.fromPeople && (
          <p className="text-sm text-muted">
            Sus integrantes son las personas con el perfil Comité en Vecinos, con el cargo que se elige en
            Administración → Comité. Cada uno elige en Mi Perfil cómo se escribe su cargo y si muestra su celular.
          </p>
        )}
      </div>
      <Panel label={full ? "Editar grupo" : "Cambiar teléfono"} name={group.title} kind="edit" position="top-4 right-4">
        <DirectoryForm
          action={actions.saveGroup}
          hidden={{ id: group.id }}
          idPrefix={`grupo-${group.id}`}
          fields={full ? groupFields(group) : [phoneField(group.phone)]}
          submitLabel="Guardar"
        />
        {full && !committee && (
          <DeleteButton
            action={actions.deleteGroup}
            id={group.id}
            label="Borrar grupo"
            name={group.title}
            warning="Se borran también sus contactos."
          />
        )}
      </Panel>

      {group.fromPeople && group.contacts.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {group.contacts.map((contact) => (
            <li key={contact.id} className="py-3">
              <ContactSummary contact={contact} />
            </li>
          ))}
        </ul>
      )}

      {!group.fromPeople && group.contacts.length > 0 && (
        <ReorderList
          className="divide-y divide-border border-t border-border"
          rowClassName="pr-14 sm:pr-40"
          action={actions.moveContact}
          items={group.contacts.map((contact) => ({
            key: contact.id,
            name: contact.name,
            summary: <ContactSummary contact={contact} />,
            details: (
              <Panel label="Editar" name={contact.name} kind="edit" position="top-3 right-0">
                <DirectoryForm
                  action={actions.saveContact}
                  hidden={{ id: contact.id, groupId: group.id }}
                  idPrefix={`contacto-${contact.id}`}
                  fields={full ? contactFields(contact) : basicsFields(contact)}
                  submitLabel="Guardar"
                />
                {full && (
                  <DeleteButton
                    action={actions.deleteContact}
                    id={contact.id}
                    label="Quitar contacto"
                    name={contact.name}
                  />
                )}
              </Panel>
            ),
          }))}
        />
      )}

      {full && !group.fromPeople && (
        <Panel label="Agregar contacto" name={group.title} kind="add">
          <DirectoryForm
            action={actions.saveContact}
            hidden={{ groupId: group.id }}
            idPrefix={`nuevo-contacto-${group.id}`}
            fields={contactFields()}
            submitLabel="Agregar contacto"
          />
        </Panel>
      )}
    </section>
  );
}

/**
 * Panel que se abre al tocar su botón. `name` completa el nombre accesible (ej: "Editar Ana Demo").
 * `edit`: lápiz y el botón a la derecha de su fila (`position`, dentro de un contenedor `relative`; el texto de
 * la fila deja el espacio con `rowText`, o `rowClassName` en una `ReorderList`); en el celular, solo el lápiz. `add`: con el más, bajo la lista.
 */
function Panel({
  label,
  name,
  kind,
  position,
  children,
}: {
  label: string;
  name?: string;
  kind: "edit" | "add";
  /** Clases de posición del botón de editar, ej: "top-3 right-0". */
  position?: string;
  children: ReactNode;
}) {
  const edit = kind === "edit";
  const Icon = edit ? PencilIcon : PlusIcon;
  return (
    // * Cerrado, el de editar no ocupa lugar (su botón va sobre la fila): sin el margen de la lista.
    <ClosingDetails className={`group ${edit ? "not-open:mb-0" : ""}`}>
      <summary
        className={`${summaryClass} ${edit ? `absolute ${position ?? "top-0 right-0"} w-11 justify-center px-0 group-open:border-primary group-open:bg-primary/12 sm:w-auto sm:px-4` : ""}`}
        aria-label={name ? `${label} ${name}` : edit ? label : undefined}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className={edit ? "hidden sm:inline" : undefined}>{label}</span>
      </summary>
      <div className="mt-3 space-y-4 rounded-2xl border border-border bg-surface p-4">{children}</div>
    </ClosingDetails>
  );
}

function DeleteButton({
  action,
  id,
  label,
  name,
  warning,
}: {
  action: DirectoryActions["deleteContact"];
  id: string;
  label: string;
  name: string;
  warning?: string;
}) {
  return (
    <ActionForm action={action} className="flex flex-col items-start gap-2 border-t border-border pt-4">
      <input type="hidden" name="id" value={id} />
      {warning && <p className="text-sm text-muted">{warning}</p>}
      <button type="submit" className={dangerButton} aria-label={`${label} ${name}`}>
        {label}
      </button>
    </ActionForm>
  );
}

const phoneField = (value?: string): DirectoryField => ({
  name: "phone",
  label: "Teléfono",
  type: "tel",
  optional: true,
  value,
  placeholder: "9 1234 5678",
});

function groupFields(group?: ContactGroup): DirectoryField[] {
  return [
    { name: "title", label: "Nombre del grupo", value: group?.title, placeholder: "Conserjería", maxLength: 60 },
    { name: "email", label: "Correo", type: "email", optional: true, value: group?.email, maxLength: 120 },
    phoneField(group?.phone),
  ];
}

function basicsFields(contact?: Contact): DirectoryField[] {
  return [
    { name: "role", label: "Cargo", optional: true, value: contact?.role, placeholder: "Tesorero", maxLength: 60 },
    {
      name: "unitLabel",
      label: "Vivienda",
      optional: true,
      value: contact?.unitLabel,
      placeholder: "Casa 12",
      maxLength: 60,
    },
    phoneField(contact?.phone),
  ];
}

function contactFields(contact?: Contact): DirectoryField[] {
  return [
    { name: "name", label: "Nombre", value: contact?.name, maxLength: 120 },
    ...basicsFields(contact),
    { name: "email", label: "Correo", type: "email", optional: true, value: contact?.email, maxLength: 120 },
  ];
}

function linkFields(link?: { label: string; url: string; description?: string }): DirectoryField[] {
  return [
    { name: "label", label: "Nombre", value: link?.label, placeholder: "Reglamento", maxLength: 120 },
    { name: "url", label: "Enlace", type: "url", value: link?.url, placeholder: "https://…", maxLength: 500 },
    { name: "description", label: "Descripción", optional: true, value: link?.description, maxLength: 200 },
  ];
}

const noteTextField = (value?: string): DirectoryField => ({
  name: "text",
  label: "Texto",
  multiline: true,
  value,
  maxLength: 2000,
});

function noteFields(note?: { title: string; text: string }): DirectoryField[] {
  return [{ name: "title", label: "Título", value: note?.title, maxLength: 120 }, noteTextField(note?.text)];
}
