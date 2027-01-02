"use client";

import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import type { ConciergeKind } from "@/types/content";
import type { PhotoRules } from "@/types/site";
import type { ActionResult } from "@/components/ui/action-result";
import { ConciergeForm } from "./ConciergeForm";
import { ConciergePhoto } from "./ConciergePhoto";
import { ConciergePhotoForm } from "./ConciergePhotoForm";
import { ReplacementNoticeForm, type ReplacementNotice } from "./ReplacementNoticeForm";
import type { ConciergeAction } from "./types";
import { buttonClass } from "@/components/ui/button-styles";
import { badgeTone } from "@/components/ui/badge-styles";

export type ConciergeItem = {
  id: string;
  name: string;
  /** "12.345.678-5". */
  rutLabel: string;
  fields: { rut: string; firstName: string; lastName: string };
  status: "approved" | "pending" | "rejected" | "inactive";
  statusLabel: string;
  kind: ConciergeKind;
  /** "Titular" o "Reemplazo". */
  kindLabel: string;
  photoSrc?: string;
  /** Ej: "Sin PIN: lo crea en su primer turno" o "PIN bloqueado hasta las 10:15". */
  pinLabel: string;
  hasPin: boolean;
  /** "Con huella" o "Sin huella: …"; sin valor, no se menciona (la huella está apagada y no tiene). */
  passkeyLabel?: string;
  hasPasskey: boolean;
  /** Con un reemplazo aprobado: elegir cuándo atiende y abrir el aviso a la comunidad. */
  replacementNotice?: ReplacementNotice;
  /** Lo que se abre o descarga desde su menú y este perfil puede ver: sus turnos, su ficha en PDF, avisar… */
  links?: { id: string; label: string; href: string; download?: boolean }[];
};

type Props = {
  concierge: ConciergeItem;
  saveAction: ConciergeAction;
  /** Reciben `id` (y `approve` o `active`). */
  reviewAction: ResultAction;
  setActiveAction: ResultAction;
  resetPinAction: ResultAction;
  removePasskeyAction: ResultAction;
  /** Recibe `id` y `photo`. */
  uploadPhotoAction: (formData: FormData) => Promise<ActionResult>;
  removePhotoAction: ResultAction;
  photoRules: PhotoRules;
};

const outlineButton = buttonClass("secondary", "sm");

/**
 * Conserje de la caseta para la gestión: su estado y su PIN (nunca el PIN mismo). Un reemplazo pendiente se
 * aprueba o rechaza aquí; el resto, desde su menú ⋮.
 */
/**
 * * Estado con su color: pendiente en el acento (espera respuesta); dado de baja o rechazado en rojo, con borde y
 * * texto como la marca "Bloqueado" de los vecinos (ya no trabaja en la caseta).
 */
const statusClass: Record<ConciergeItem["status"], string> = {
  approved: "bg-surface",
  pending: badgeTone.warning,
  rejected: "border border-danger text-danger",
  inactive: "border border-danger text-danger",
};

export function ConciergeCard({
  concierge,
  saveAction,
  reviewAction,
  setActiveAction,
  resetPinAction,
  removePasskeyAction,
  uploadPhotoAction,
  removePhotoAction,
  photoRules,
}: Props) {
  const active = concierge.status === "approved" || concierge.status === "pending";
  const actions: MenuAction[] = [
    ...(concierge.links ?? []),
    ...(concierge.replacementNotice
      ? [
          {
            id: "announce",
            label: "Avisar a la comunidad",
            panel: <ReplacementNoticeForm id={concierge.id} {...concierge.replacementNotice} />,
          },
        ]
      : []),
    {
      id: "edit",
      label: "Editar datos",
      panel: (
        <ConciergeForm
          action={saveAction}
          extra={{ intent: "update", id: concierge.id }}
          initial={concierge.fields}
          kind={concierge.kind}
          submitLabel="Guardar cambios"
          idPrefix={`edit-${concierge.id}`}
        />
      ),
    },
    {
      id: "photo",
      label: concierge.photoSrc ? "Cambiar foto" : "Agregar foto",
      panel: (
        <ConciergePhotoForm
          id={concierge.id}
          name={concierge.name}
          hasPhoto={Boolean(concierge.photoSrc)}
          rules={photoRules}
          uploadAction={uploadPhotoAction}
          removeAction={removePhotoAction}
        />
      ),
    },
  ];
  if (active && concierge.hasPin)
    actions.push({
      id: "reset-pin",
      label: "Restablecer PIN",
      panel: (
        <ConfirmForm
          action={resetPinAction}
          fields={{ id: concierge.id }}
          title={`¿Restablecer el PIN de ${concierge.name}?`}
          text={`Se borra el PIN de ${concierge.name} (y se desbloquea si estaba bloqueado). En su próximo turno, el PIN que escriba quedará como el suyo.`}
          button="Sí, restablecer PIN"
        />
      ),
    });
  if (concierge.hasPasskey)
    actions.push({
      id: "remove-passkey",
      label: "Quitar huella",
      destructive: true,
      panel: (
        <ConfirmForm
          action={removePasskeyAction}
          fields={{ id: concierge.id }}
          title={`¿Quitar la huella de ${concierge.name}?`}
          text={`${concierge.name} vuelve a identificarse con su PIN hasta que registre su huella en un celular nuevo. Úsalo si perdió o cambió el celular.`}
          button="Sí, quitar huella"
        />
      ),
    });
  if (active)
    actions.push({
      id: "deactivate",
      label: "Dar de baja",
      destructive: true,
      panel: (
        <ConfirmForm
          action={setActiveAction}
          fields={{ id: concierge.id, active: "false" }}
          title={`¿Dar de baja a ${concierge.name}?`}
          text={`${concierge.name} sale de la lista de la caseta y se cierra su turno, si está de turno. Lo que registró conserva su nombre.`}
          button="Sí, dar de baja"
        />
      ),
    });
  else
    actions.push({
      id: "reactivate",
      label: "Reactivar",
      panel: (
        <ConfirmForm
          action={setActiveAction}
          fields={{ id: concierge.id, active: "true" }}
          title={`¿Reactivar a ${concierge.name}?`}
          severity="info"
          text={`${concierge.name} vuelve a la lista de la caseta.`}
          button="Sí, reactivar"
        />
      ),
    });

  return (
    <article
      aria-label={concierge.name}
      className="relative space-y-3 rounded-2xl border border-border bg-background p-4"
    >
      <div className="flex flex-wrap gap-4 pr-12">
        <ConciergePhoto name={concierge.name} src={concierge.photoSrc} />
        <div className="min-w-0 flex-1 basis-32 space-y-1">
          <p className="font-semibold">{concierge.name}</p>
          <p className="text-sm">
            <span
              data-status={concierge.status}
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass[concierge.status]}`}
            >
              {concierge.statusLabel}
            </span>{" "}
            <span className="text-muted">{concierge.kindLabel}</span>
          </p>
          <p className="text-sm text-muted">RUT {concierge.rutLabel}</p>
          <p className="text-sm text-muted">{concierge.pinLabel}</p>
          {concierge.passkeyLabel && <p className="text-sm text-muted">{concierge.passkeyLabel}</p>}
        </div>
      </div>
      {concierge.status === "pending" && (
        <div className="flex flex-wrap gap-2">
          <ActionForm action={reviewAction}>
            <input type="hidden" name="id" value={concierge.id} />
            <input type="hidden" name="approve" value="true" />
            <button
              type="submit"
              aria-label={`Aprobar a ${concierge.name}`}
              className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
            >
              Aprobar
            </button>
          </ActionForm>
          <ActionForm action={reviewAction}>
            <input type="hidden" name="id" value={concierge.id} />
            <input type="hidden" name="approve" value="false" />
            <button type="submit" aria-label={`Rechazar a ${concierge.name}`} className={outlineButton}>
              Rechazar
            </button>
          </ActionForm>
        </div>
      )}
      <ActionMenu label={`Opciones de ${concierge.name}`} actions={actions} />
    </article>
  );
}
