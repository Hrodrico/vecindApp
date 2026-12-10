"use client";

import { useState } from "react";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { PlateField } from "@/components/ui/PlateField";
import { useResultAction } from "@/components/ui/useNotifyResult";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";

/** Visita frecuente ya formateada para mostrarla. */
export type FrequentVisitorItem = {
  id: string;
  name: string;
  /** Solo en el libro de todas las viviendas (conserjería, administración). */
  unitLabel?: string;
  pending: boolean;
  /** Ej: "Por aprobar" o "Aprobada". */
  statusLabel: string;
  /** Ej: "Familiar · 12.345.678-5". */
  details: string;
  plates: { id: string; label: string; approved: boolean }[];
  /** Lo que dijo la administración al aprobar o rechazar. */
  reviewNote?: string;
  /** Hay algo nuevo por aprobar (la visita o una patente). */
  awaitsReview: boolean;
};

type Props = {
  item: FrequentVisitorItem;
  /** Sin acciones, solo lectura (conserjería). Recibe `id`, `plate` y `foreign`. */
  addPlateAction?: ResultAction;
  /** Recibe `plateId`. */
  removePlateAction?: ResultAction;
  /** Recibe `id`. */
  removeAction?: ResultAction;
  /** Visto bueno (la administración). Recibe `id`, `decision` ("approve" o "reject") y `note`. */
  reviewAction?: ResultAction;
  /** Patentes por visita: con el máximo, no se ofrece agregar otra. */
  maxPlates: number;
  maxNoteLength: number;
  /** Cómo llama el condominio al personal de la caseta (conserje o guardia). */
  term?: BoothTerm;
};

const badge = "rounded-full px-3 py-0.5 text-sm font-semibold";

/** Visita frecuente con su estado, patentes (las nuevas, por aprobar) y su menú ⋮ según el perfil. */
export function FrequentVisitorCard({
  item,
  addPlateAction,
  removePlateAction,
  removeAction,
  reviewAction,
  maxPlates,
  maxNoteLength,
  term = DEFAULT_BOOTH_TERM,
}: Props) {
  const actions: MenuAction[] = [];
  if (reviewAction && item.awaitsReview)
    actions.push({
      id: "review",
      label: item.pending ? "Aprobar o rechazar" : "Revisar patentes nuevas",
      panel: <ReviewForm id={item.id} pending={item.pending} action={reviewAction} maxNoteLength={maxNoteLength} />,
    });
  if (addPlateAction && item.plates.length < maxPlates)
    actions.push({ id: "plate", label: "Agregar patente", panel: <PlateForm id={item.id} action={addPlateAction} /> });
  if (removeAction)
    actions.push({
      id: "remove",
      label: "Dar de baja",
      destructive: true,
      panel: (
        <ConfirmForm
          action={removeAction}
          fields={{ id: item.id }}
          title={`¿Dar de baja a ${item.name}?`}
          text={boothText(`Desde ya, la conserjería debe anunciar a ${item.name}. Se avisa a la administración.`, term)}
          button="Sí, dar de baja"
        />
      ),
    });

  return (
    <article aria-label={item.name} className="relative space-y-2 rounded-2xl border border-border bg-background p-4">
      <div className="space-y-1 pr-12">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{item.name}</span>
          <span className={`${badge} ${item.pending ? "bg-accent text-accent-foreground" : "bg-surface text-muted"}`}>
            {item.statusLabel}
          </span>
        </p>
        {item.unitLabel && <p className="text-sm font-semibold">{item.unitLabel}</p>}
        {item.details && <p className="text-sm text-muted">{item.details}</p>}
      </div>
      {item.plates.length > 0 && (
        <ul aria-label={`Patentes de ${item.name}`} className="flex flex-wrap gap-2">
          {item.plates.map((plate) => (
            <li
              key={plate.id}
              className="flex items-center gap-1 rounded-xl border border-border bg-surface py-1 pr-1 pl-3 text-sm"
            >
              <span className="font-mono font-semibold">{plate.label}</span>
              {!plate.approved && <span className="text-muted">· por aprobar</span>}
              {removePlateAction && (
                <ActionForm action={removePlateAction}>
                  <input type="hidden" name="plateId" value={plate.id} />
                  <button
                    type="submit"
                    aria-label={`Quitar la patente ${plate.label}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold text-muted transition hover:bg-background hover:text-foreground"
                  >
                    ×
                  </button>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      {item.reviewNote && (
        <p className="text-sm">
          <span className="font-semibold">Administración:</span> {item.reviewNote}
        </p>
      )}
      <ActionMenu label={`Opciones de ${item.name}`} actions={actions} />
    </article>
  );
}

function PlateForm({ id, action }: { id: string; action: ResultAction }) {
  const [state, formAction, pending] = useResultAction(action, { status: "idle" });
  const [foreign, setForeign] = useState(false);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <PlateField
        id={`frequent-plate-${id}`}
        name="plate"
        label="Patente"
        placeholder={foreign ? "AB123CD" : "BBCC-12"}
        foreign={foreign}
        required
      />
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="foreign"
          checked={foreign}
          onChange={(e) => setForeign(e.target.checked)}
          className="h-5 w-5 accent-primary"
        />
        Patente extranjera
      </label>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        Agregar patente
      </button>
    </form>
  );
}

function ReviewForm({
  id,
  pending: isPending,
  action,
  maxNoteLength,
}: {
  id: string;
  pending: boolean;
  action: ResultAction;
  maxNoteLength: number;
}) {
  const [state, formAction, pending] = useResultAction(action, { status: "idle" });
  const noteId = `review-note-${id}`;
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor={noteId} className="mb-1 block text-sm font-semibold">
          Nota para la vivienda <span className="font-normal text-muted">(opcional)</span>
        </label>
        <textarea
          id={noteId}
          name="note"
          rows={2}
          maxLength={maxNoteLength}
          className="w-full rounded-xl border border-border bg-background px-3 py-2"
        />
      </div>
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
          className="min-h-11 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
        >
          {isPending ? "Aprobar" : "Aprobar patentes"}
        </button>
        <button
          type="submit"
          name="decision"
          value="reject"
          disabled={pending}
          className="min-h-11 rounded-full border border-border px-6 font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
        >
          {isPending ? "Rechazar" : "Rechazar patentes"}
        </button>
      </div>
    </form>
  );
}
