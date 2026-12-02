"use client";

import type { PersonFormFields } from "@/lib/residents";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { FormMessage } from "@/components/ui/FormMessage";
import { MovePersonForm } from "./MovePersonForm";
import { PersonForm } from "./PersonForm";
import type { Option, ResidentAction, ResidentFormState } from "./types";
import { useResultAction } from "@/components/ui/useNotifyResult";

export type UnitPersonItem = {
  id: string;
  name: string;
  relation: string;
  relationLabel: string;
  /** Solo si no es vecino, ej: "Comité". */
  roleLabel?: string;
  /** Ej: "ana@correo.cl · +56 9 1234 5678"; sin correo, el aviso de que no puede ingresar. */
  contact: string;
  /** Datos para el formulario de edición. */
  fields: PersonFormFields;
  /** Si no puede cambiarse el perfil (ej: es la propia cuenta), por qué. */
  roleLockedReason?: string;
  /** La propia cuenta: no se da de baja ni se quita a sí misma. */
  isSelf: boolean;
};

type Props = {
  person: UnitPersonItem;
  unitId: string;
  unitLabel: string;
  roleOptions: Option[];
  relationOptions: Option[];
  /** Viviendas a las que se puede mudar. */
  moveOptions: Option[];
  /** Patentes de esta vivienda (`value`: id). */
  plates: Option[];
  saveAction: ResidentAction;
  moveAction: ResidentAction;
  /** Recibe `personId` y `unitId`. */
  removeAction: ResidentAction;
  /** Recibe `personId` y `active` ("false" para dar de baja). */
  setActiveAction: ResidentAction;
};

const confirmButton =
  "min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground disabled:opacity-50 sm:w-auto";

/** Confirmación de una acción con su resultado (ej: quitar de la vivienda, dar de baja). */
function ConfirmForm({
  action,
  fields,
  text,
  button,
}: {
  action: ResidentAction;
  fields: Record<string, string>;
  text: string;
  button: string;
}) {
  // * La persona sale de esta vivienda con el éxito: se notifica al responder (ver useResultAction).
  const [state, formAction, pending] = useResultAction<ResidentFormState>(action, { status: "idle" });
  return (
    <form action={formAction} className="space-y-3">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <p>{text}</p>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={confirmButton}>
        {button}
      </button>
    </form>
  );
}

/** Persona de una vivienda con su menú ⋮: editar sus datos, mudarla, quitarla de la vivienda o darla de baja. */
export function UnitPersonCard({
  person,
  unitId,
  unitLabel,
  roleOptions,
  relationOptions,
  moveOptions,
  plates,
  saveAction,
  moveAction,
  removeAction,
  setActiveAction,
}: Props) {
  const actions: MenuAction[] = [
    {
      id: "edit",
      label: "Editar datos",
      panel: (
        <PersonForm
          action={saveAction}
          extra={{ intent: "update", personId: person.id, unitId }}
          initial={{ ...person.fields, relation: person.relation }}
          roleOptions={roleOptions}
          relationOptions={relationOptions}
          roleLockedReason={person.roleLockedReason}
          submitLabel="Guardar cambios"
          idPrefix={`edit-${person.id}`}
        />
      ),
    },
  ];
  if (moveOptions.length) {
    actions.push({
      id: "move",
      label: "Cambiar de vivienda",
      panel: (
        <MovePersonForm
          personId={person.id}
          personName={person.name}
          fromUnitId={unitId}
          unitOptions={moveOptions}
          relationOptions={relationOptions}
          currentRelation={person.relation}
          plates={plates}
          action={moveAction}
        />
      ),
    });
  }
  if (!person.isSelf) {
    actions.push(
      {
        id: "remove",
        label: "Quitar de esta vivienda",
        panel: (
          <ConfirmForm
            action={removeAction}
            fields={{ personId: person.id, unitId }}
            text={`${person.name} deja de estar en ${unitLabel}, pero sigue en la app. Si se fue del condominio, mejor dala de baja.`}
            button="Sí, quitar"
          />
        ),
      },
      {
        id: "deactivate",
        label: "Dar de baja",
        panel: (
          <ConfirmForm
            action={setActiveAction}
            fields={{ personId: person.id, active: "false" }}
            text={`${person.name} deja de poder ingresar y sale del listado. Se conserva su historial y se puede reactivar si vuelve.`}
            button="Sí, dar de baja"
          />
        ),
      },
    );
  }

  return (
    <article aria-label={person.name} className="relative space-y-3 rounded-2xl border border-border bg-background p-4">
      <div className="space-y-1 pr-12">
        <p className="font-semibold">{person.name}</p>
        <p className="text-sm">
          <span className="text-muted">{person.relationLabel}</span>
          {person.roleLabel && (
            <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold">{person.roleLabel}</span>
          )}
        </p>
        <p className="text-sm break-all text-muted">{person.contact}</p>
      </div>
      <ActionMenu label={`Opciones de ${person.name}`} actions={actions} />
    </article>
  );
}
