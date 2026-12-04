import type { ReactNode } from "react";
import type { CommunityDirectory, Contact, ContactGroup } from "@/types/content";
import { ActionForm } from "@/components/ui/ActionForm";
import { ReorderList } from "@/components/ui/ReorderList";
import { ChevronDownIcon, ChevronUpIcon } from "@/components/ui/icons";
import { DirectoryForm } from "./DirectoryForm";
import type { DirectoryActions, DirectoryField } from "./types";

type Props = {
  directory: CommunityDirectory;
  /** `full`: administración y super administrador. `basic`: el comité, solo lo simple. */
  access: "full" | "basic";
  /** Clave del grupo cuyo correo recibe la copia de las solicitudes (no se borra). */
  committeeKey: string;
  actions: DirectoryActions;
};

const card = "rounded-2xl border border-border bg-background p-4";
const summaryClass =
  "inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border px-4 text-sm font-semibold transition hover:border-primary";
const dangerButton =
  "min-h-11 rounded-full border border-danger px-4 text-sm font-semibold text-danger transition active:scale-95 motion-reduce:active:scale-100";
const iconButton =
  "inline-flex h-11 w-11 items-center justify-center rounded-full border border-border transition hover:border-primary disabled:opacity-40";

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
        {directory.groups.length === 0 && <p className="text-muted">Aún no hay grupos en el directorio.</p>}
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
          <Panel label="Agregar grupo">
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
          <div className={`${card} space-y-3`}>
            {directory.bankAccount ? (
              <p className="text-sm text-muted">
                {directory.bankAccount.bank} · {directory.bankAccount.accountType} N°{" "}
                {directory.bankAccount.accountNumber} · {directory.bankAccount.holder}
              </p>
            ) : (
              <p className="text-sm text-muted">Sin cuenta cargada.</p>
            )}
            <Panel label={directory.bankAccount ? "Editar cuenta" : "Agregar cuenta"}>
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
                <li key={link.id} className="space-y-2 py-3">
                  <p className="font-medium">{link.label}</p>
                  <p className="text-sm break-all text-muted">{link.url}</p>
                  <Panel label="Editar" name={link.label}>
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
          <Panel label="Agregar enlace">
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
              <li key={note.id} className="space-y-2 py-3">
                <p className="font-medium">{note.title}</p>
                <p className="line-clamp-3 text-sm whitespace-pre-line text-muted">{note.text}</p>
                <Panel label="Editar" name={note.title}>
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
          <Panel label="Agregar información">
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
    <section aria-labelledby={`grupo-${group.id}`} className={`${card} space-y-3`}>
      <div>
        <h3 id={`grupo-${group.id}`} className="font-semibold">
          {group.title}
        </h3>
        {(group.email || group.phone) && (
          <p className="text-sm break-all text-muted">{[group.phone, group.email].filter(Boolean).join(" · ")}</p>
        )}
        {committee && (
          <p className="text-sm text-muted">Su correo recibe la copia de las solicitudes, si está encendida.</p>
        )}
      </div>
      <Panel label={full ? "Editar grupo" : "Cambiar teléfono"} name={group.title}>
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

      {group.contacts.length > 0 && (
        <ReorderList className="divide-y divide-border border-t border-border">
          {group.contacts.map((contact, index) => (
            <li key={contact.id} data-reorder-key={contact.id} className="space-y-2 py-3 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{contact.name}</p>
                  {(contact.role || contact.unitLabel) && (
                    <p className="text-sm text-muted">
                      {[contact.role, contact.unitLabel].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {(contact.phone || contact.email) && (
                    <p className="text-sm break-all text-muted">
                      {[contact.phone, contact.email].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <MoveButton
                    action={actions.moveContact}
                    id={contact.id}
                    offset={-1}
                    label={`Subir a ${contact.name}`}
                    disabled={index === 0}
                  />
                  <MoveButton
                    action={actions.moveContact}
                    id={contact.id}
                    offset={1}
                    label={`Bajar a ${contact.name}`}
                    disabled={index === group.contacts.length - 1}
                  />
                </div>
              </div>
              <Panel label="Editar" name={contact.name}>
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
            </li>
          ))}
        </ReorderList>
      )}

      {full && (
        <Panel label="Agregar contacto" name={group.title}>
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

/** Panel que se abre al tocar su botón. `name` completa el nombre accesible (ej: "Editar Ana Demo"). */
function Panel({ label, name, children }: { label: string; name?: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className={summaryClass} aria-label={name ? `${label} ${name}` : undefined}>
        {label}
      </summary>
      <div className="mt-3 space-y-4 rounded-2xl border border-border bg-surface p-4">{children}</div>
    </details>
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
    <ActionForm action={action} className="space-y-2 border-t border-border pt-4">
      <input type="hidden" name="id" value={id} />
      {warning && <p className="text-sm text-muted">{warning}</p>}
      <button type="submit" className={dangerButton} aria-label={`${label} ${name}`}>
        {label}
      </button>
    </ActionForm>
  );
}

function MoveButton({
  action,
  id,
  offset,
  label,
  disabled,
}: {
  action: DirectoryActions["moveContact"];
  id: string;
  offset: -1 | 1;
  label: string;
  disabled: boolean;
}) {
  const Icon = offset < 0 ? ChevronUpIcon : ChevronDownIcon;
  return (
    // * quiet: el contacto se desliza a su nuevo lugar (ReorderList); no hace falta una notificación.
    <ActionForm action={action} quiet>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="offset" value={String(offset)} />
      <button type="submit" className={iconButton} aria-label={label} disabled={disabled}>
        <Icon className="h-5 w-5" />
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
