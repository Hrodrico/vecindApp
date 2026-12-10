"use client";

import type { PersonFormFields } from "@/lib/residents";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import { resetLoginOption } from "@/components/residents/ResetLoginOption";
import { PersonForm } from "@/components/residents/PersonForm";
import type { Option, ResidentAction } from "@/components/residents/types";
import { SignInText } from "./SignInText";
import type { SignInItem } from "./types";

export type StaffItem = {
  id: string;
  name: string;
  /** Ej: "Conserjería". */
  roleLabel: string;
  /** Ej: "conserjeria@correo.cl · 9 1234 5678"; sin correo, el aviso de que no puede ingresar. */
  contact: string;
  signIn: SignInItem;
  /** Datos para el formulario de edición. */
  fields: PersonFormFields;
  /** Si no puede cambiarse el perfil (ej: es la propia cuenta), por qué. */
  roleLockedReason?: string;
  /** La propia cuenta: no se da de baja a sí misma. */
  isSelf: boolean;
  /** Si tiene ingreso seguro, qué (ej: "1 passkey"). */
  secureLogin?: string;
};

type Props = {
  person: StaffItem;
  roleOptions: Option[];
  saveAction: ResidentAction;
  /** Recibe `personId` y `active` ("false" para dar de baja). */
  setActiveAction: ResidentAction;
  /** Recibe `personId`: restablecer su ingreso seguro. */
  resetLoginAction?: ResidentAction;
};

/** Cuenta de personal con su último ingreso y su menú ⋮: editar sus datos o darla de baja. */
export function StaffCard({ person, roleOptions, saveAction, setActiveAction, resetLoginAction }: Props) {
  const actions: MenuAction[] = [
    {
      id: "edit",
      label: "Editar datos",
      panel: (
        <PersonForm
          action={saveAction}
          extra={{ intent: "update", personId: person.id }}
          initial={{ ...person.fields, relation: "" }}
          roleOptions={roleOptions}
          roleLockedReason={person.roleLockedReason}
          submitLabel="Guardar cambios"
          idPrefix={`edit-${person.id}`}
        />
      ),
    },
  ];
  if (!person.isSelf) {
    actions.push({
      id: "deactivate",
      label: "Dar de baja",
      destructive: true,
      panel: (
        <ConfirmForm
          action={setActiveAction}
          fields={{ personId: person.id, active: "false" }}
          title={`¿Dar de baja a ${person.name}?`}
          text={`${person.name} deja de poder ingresar. Se conserva su historial y se puede reactivar si vuelve.`}
          button="Sí, dar de baja"
        />
      ),
    });
  }

  const resetLogin = resetLoginOption(person, resetLoginAction);
  if (resetLogin) actions.push(resetLogin);

  return (
    <article aria-label={person.name} className="relative space-y-3 rounded-2xl border border-border bg-background p-4">
      <div className="space-y-1 pr-12">
        <p className="font-semibold">{person.name}</p>
        <p className="text-sm">
          <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold">{person.roleLabel}</span>
        </p>
        <p className="text-sm break-all text-muted">{person.contact}</p>
        <SignInText signIn={person.signIn} />
      </div>
      <ActionMenu label={`Opciones de ${person.name}`} actions={actions} />
    </article>
  );
}
