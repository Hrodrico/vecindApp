"use client";

import { householdText, type PersonFormFields } from "@/lib/residents";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { BlockedChip } from "./BlockedChip";
import { resetLoginOption } from "./ResetLoginOption";
import { BelongingsField, type Household } from "./BelongingsField";
import { ConfirmForm } from "./ConfirmForm";
import { MovePersonForm } from "./MovePersonForm";
import { PersonForm } from "./PersonForm";
import type { Option, ResidentAction } from "./types";

export type UnitPersonItem = {
  id: string;
  name: string;
  relation: string;
  relationLabel: string;
  /** Dueño (o su cónyuge) de una casa arrendada. */
  livesElsewhere?: boolean;
  /** Solo si no es vecino, ej: "Comité". */
  roleLabel?: string;
  /** Ej: "ana@correo.cl · 9 1234 5678"; sin correo, el aviso de que no puede ingresar. */
  contact: string;
  /** Datos para el formulario de edición. */
  fields: PersonFormFields;
  /** Si no puede cambiarse el perfil (ej: es la propia cuenta), por qué. */
  roleLockedReason?: string;
  /** La propia cuenta: no se da de baja ni se quita a sí misma. */
  isSelf: boolean;
  /** Si tiene ingreso seguro, qué (ej: "app de códigos y 1 passkey"). */
  secureLogin?: string;
  /** Bloqueada por el super administrador: solo él lo ve (el conflicto puede ser con la administración). */
  blocked?: boolean;
};

type Props = {
  person: UnitPersonItem;
  unitId: string;
  unitLabel: string;
  roleOptions: Option[];
  relationOptions: Option[];
  /** Viviendas a las que se puede mudar. */
  moveOptions: Option[];
  /** Vehículos y mascotas de la casa, y qué pasa con ellos si esta persona se va. */
  household: Household;
  /** Visitas frecuentes que esta persona pidió para la vivienda (`value`: id): se dan de baja si se va. */
  frequentVisitors?: Option[];
  saveAction: ResidentAction;
  moveAction: ResidentAction;
  /** Recibe `personId` y `unitId`. */
  removeAction: ResidentAction;
  /** Recibe `personId` y `active` ("false" para dar de baja). */
  setActiveAction: ResidentAction;
  /** Recibe `personId`; solo si quien mira puede restablecer su ingreso. */
  resetLoginAction?: ResidentAction;
  /** Recibe `personId` y `blocked` ("true" para bloquear); solo para el super administrador. */
  blockAction?: ResidentAction;
};

/** Persona de una vivienda con su menú ⋮: editar sus datos, mudarla, quitarla de la vivienda o darla de baja. */
export function UnitPersonCard({
  person,
  unitId,
  unitLabel,
  roleOptions,
  relationOptions,
  moveOptions,
  household,
  frequentVisitors = [],
  saveAction,
  moveAction,
  removeAction,
  setActiveAction,
  resetLoginAction,
  blockAction,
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
          household={household}
          action={moveAction}
        />
      ),
    });
  }
  // * Quitarla o darla de baja da de baja sus visitas frecuentes; en una mudanza se las lleva.
  const frequentNote = frequentVisitors.length
    ? ` Sus ${frequentVisitors.length === 1 ? "visita frecuente se da" : `${frequentVisitors.length} visitas frecuentes se dan`} de baja; si se cambia a otra vivienda del condominio, usa "Cambiar de vivienda" para llevárselas.`
    : "";
  const things = householdText(household.vehicles.length, household.pets.length);
  // * Nadie se queda: sale todo lo de la casa y se cancela lo pendiente (clear_empty_unit() en la base).
  const last = household.leaving.preset === "all" && !household.leaving.choose;
  const leavingNote = last
    ? `${things && ` También salen de la casa ${things}.`} Como no queda nadie, se cancelan sus reservas futuras y las encomiendas que esperaba.`
    : "";
  if (!person.isSelf) {
    actions.push(
      {
        id: "remove",
        label: "Quitar de esta vivienda",
        destructive: true,
        panel: (
          <ConfirmForm
            action={removeAction}
            fields={{ personId: person.id, unitId }}
            title={`¿Quitar a ${person.name} de ${unitLabel}?`}
            text={`${person.name} deja de estar en ${unitLabel}, pero sigue en la app. Si se fue del condominio, mejor dala de baja.${leavingNote}${frequentNote}`}
            button="Sí, quitar"
          >
            <BelongingsField household={household} personName={person.name} />
          </ConfirmForm>
        ),
      },
      {
        id: "deactivate",
        label: "Dar de baja",
        destructive: true,
        panel: (
          <ConfirmForm
            action={setActiveAction}
            fields={{ personId: person.id, unitId, active: "false" }}
            title={`¿Dar de baja a ${person.name}?`}
            text={`${person.name} deja de poder ingresar y sale del listado. Se conserva su historial y se puede reactivar si vuelve.${leavingNote}${frequentNote}`}
            button="Sí, dar de baja"
          >
            <BelongingsField household={household} personName={person.name} />
          </ConfirmForm>
        ),
      },
    );
  }

  const resetLogin = resetLoginOption(person, resetLoginAction);
  if (resetLogin) actions.push(resetLogin);

  if (blockAction && !person.isSelf) {
    actions.push({
      id: "block",
      label: person.blocked ? "Desbloquear" : "Bloquear",
      panel: (
        <ConfirmForm
          action={blockAction}
          fields={{ personId: person.id, blocked: String(!person.blocked) }}
          title={person.blocked ? `¿Desbloquear a ${person.name}?` : `¿Bloquear a ${person.name}?`}
          text={
            person.blocked
              ? `${person.name} recupera su perfil y vuelve a comentar, reaccionar y gestionar lo que le corresponda.`
              : `${person.name} queda como vecino sin voz: pierde los permisos de gestión (comité, eventos) y no comenta, no da me gusta ni apoya solicitudes. Sigue usando lo de su vivienda y verá un aviso de acceso limitado. Solo tú ves que está bloqueado.`
          }
          button={person.blocked ? "Sí, desbloquear" : "Sí, bloquear"}
          severity={person.blocked ? "info" : "warning"}
        />
      ),
    });
  }

  return (
    <article aria-label={person.name} className="relative space-y-3 rounded-2xl border border-border bg-background p-4">
      <div className="space-y-1 pr-12">
        <p className="font-semibold">{person.name}</p>
        <p className="text-sm">
          <span className="text-muted">
            {person.relationLabel}
            {person.livesElsewhere && " · no vive aquí"}
          </span>
          {/* * Un espacio y no un margen: si el chip baja de línea, queda alineado al borde. */}{" "}
          {person.roleLabel && (
            <span className="inline-block rounded-full bg-surface px-2 py-0.5 text-xs font-semibold whitespace-nowrap">
              {person.roleLabel}
            </span>
          )}
          {person.blocked && <BlockedChip className="ml-2" />}
        </p>
        <p className="text-sm break-all text-muted">{person.contact}</p>
      </div>
      <ActionMenu label={`Opciones de ${person.name}`} actions={actions} />
    </article>
  );
}
