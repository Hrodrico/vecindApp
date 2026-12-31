"use client";

import Image from "next/image";
import { useState } from "react";
import { PackageIcon } from "@/components/ui/icons";
import { ActionForm } from "@/components/ui/ActionForm";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import type { ResultAction } from "@/components/ui/action-result";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { ContactButtons } from "./ContactButtons";
import {
  AuthorizeForm,
  CloseForm,
  CorrectForm,
  DeliverForm,
  DeliveryNoteForm,
  type AuthorizeAction,
} from "./ParcelPanels";
import type { Option, ParcelItem, ParcelPersonOption } from "./types";
import { badgeTone } from "@/components/ui/badge-styles";

/** Acciones de la caseta y la administración. */
export type ParcelStaffActions = {
  units: Option[];
  people: ParcelPersonOption[];
  /** El condominio usa citófono para avisar a quien no tiene celular. */
  intercom?: boolean;
  /** Recibe `id` y `pickup`. */
  deliver: ResultAction;
  /** Recibe `id`, `unitId`, `recipient` y `recipientName`. */
  correct: ResultAction;
  /** Recibe `id`, `reason` y `note`. */
  close: ResultAction;
  /** Recibe `id` y `note`. */
  note: ResultAction;
};

/** Acciones del destinatario. */
export type ParcelOwnerActions = {
  /** Recibe `id`. */
  reject: ResultAction;
  authorize: AuthorizeAction;
  /** Recibe `id`. */
  unauthorize: ResultAction;
};

type Props = {
  item: ParcelItem;
  staff?: ParcelStaffActions;
  owner?: ParcelOwnerActions;
  /** Cómo llama el condominio al personal de la caseta (conserje o guardia). */
  term?: BoothTerm;
};

const badge = "rounded-full px-3 py-0.5 text-sm font-semibold";

/** Una encomienda con su estado y lo que puede hacer quien la mira: la caseta la entrega, el destinatario la autoriza. */
export function ParcelCard({ item, staff, owner, term = DEFAULT_BOOTH_TERM }: Props) {
  const [open, setOpen] = useState<"deliver" | "correct" | "authorize" | "reject" | "photo" | null>(null);
  const toggle = (panel: NonNullable<typeof open>) => setOpen((current) => (current === panel ? null : panel));
  const pending = item.status === "pending";
  // * No se entrega sin revisar a quién.
  const review = item.notMine || item.previousHousehold;
  // * Resuelto lo que abrió el panel (corregida, autorizada), se cierra solo.
  const staffPanel = open === "deliver" || (open === "correct" && review) ? open : null;
  const ownerPanel = open === "reject" || (open === "authorize" && !item.authorizedLabel) ? open : null;
  const panelId = `panel-encomienda-${item.id}`;

  const actions: MenuAction[] = [];
  if (staff && pending) {
    if (!review)
      actions.push({
        id: "correct",
        label: "Corregir casa o destinatario",
        panel: (
          <CorrectForm
            item={item}
            units={staff.units}
            people={staff.people}
            intercom={staff.intercom}
            action={staff.correct}
          />
        ),
      });
    actions.push({
      id: "close",
      label: "Cerrar sin entregar",
      destructive: true,
      panel: <CloseForm item={item} action={staff.close} />,
    });
  }
  if (staff && item.status === "delivered")
    actions.push({
      id: "note",
      label: item.note ? "Editar nota de la entrega" : "Agregar nota a la entrega",
      panel: <DeliveryNoteForm item={item} action={staff.note} />,
    });

  return (
    <article
      id={`encomienda-${item.id}`}
      aria-label={[item.title, item.subtitle].filter(Boolean).join(", ")}
      className="relative flex scroll-mt-24 flex-col gap-3 rounded-2xl border border-border bg-background p-4 target:border-primary target:ring-1 target:ring-primary"
    >
      <div className={`flex gap-3 ${actions.length ? "pr-10" : ""}`}>
        {item.photo ? (
          <button
            type="button"
            onClick={() => toggle("photo")}
            aria-expanded={open === "photo"}
            aria-label="Ver la foto del paquete"
            className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface"
          >
            <Image src={item.photo.thumbSrc} alt="" fill sizes="64px" unoptimized className="object-cover" />
          </button>
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-surface">
            <PackageIcon aria-hidden className="h-7 w-7 text-muted" />
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-lg leading-snug font-semibold">{item.title}</p>
          {item.subtitle && <p className="font-semibold">{item.subtitle}</p>}
          {item.lines.map((line) => (
            <p key={line} className="text-sm text-muted">
              {line}
            </p>
          ))}
        </div>
      </div>

      {(item.late || review || item.fragile || item.refrigerated || item.important || !pending) && (
        <ul aria-label="Estado" className="flex flex-wrap gap-2">
          {review && (
            <li className={`${badge} bg-danger text-danger-foreground`}>
              {staff ? "Revisar destinatario" : "En revisión"}
            </li>
          )}
          {item.late && <li className={`${badge} ${badgeTone.warning}`}>Atrasada</li>}
          {item.important && (
            <li className={`${badge} bg-primary text-primary-foreground`}>
              {item.letter ? "Carta certificada" : "Importante"}
            </li>
          )}
          {!pending && <li className={`${badge} bg-surface text-muted`}>{item.statusLabel}</li>}
          {item.refrigerated && <li className={`${badge} bg-surface`}>Refrigerada</li>}
          {item.fragile && <li className={`${badge} bg-surface`}>Frágil</li>}
        </ul>
      )}

      {item.note && (
        <p className="text-sm">
          <span className="font-semibold">Nota:</span> {item.note}
        </p>
      )}

      {open === "photo" && item.photo && (
        <Image
          src={item.photo.src}
          alt="Foto del paquete"
          width={item.photo.width}
          height={item.photo.height}
          unoptimized
          className="h-auto max-h-[70vh] w-full rounded-xl bg-surface object-contain"
        />
      )}

      {staff && pending && (
        <>
          {item.notMine && (
            <Alert severity="warning">
              <p className="font-semibold">{item.recipientName} dice que no es suya</p>
              <p className="mt-0.5">Revisa la etiqueta y corrige la casa o el destinatario antes de entregarla.</p>
            </Alert>
          )}
          {item.previousHousehold && !item.notMine && (
            <Alert severity="warning">
              <p className="font-semibold">Llegó antes que quienes viven ahora en la casa</p>
              <p className="mt-0.5">
                No les avises por ella: puede ser de quien vivía ahí. Si es de ellos, corrige el destinatario; si no,
                pregunta a la administración antes de cerrarla.
              </p>
            </Alert>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggle(review ? "correct" : "deliver")}
              aria-expanded={staffPanel !== null}
              aria-controls={panelId}
              className={buttonClass("primary", "sm")}
            >
              {review ? "Corregir destinatario" : "Entregar"}
            </button>
            {!review && item.staff && (
              <ContactButtons contacts={item.staff.contacts} photoSrc={item.photo?.src} intercom={staff.intercom} />
            )}
          </div>
          <div id={panelId} hidden={!staffPanel} className="rounded-2xl bg-surface p-4">
            {staffPanel === "deliver" && <DeliverForm item={item} action={staff.deliver} />}
            {staffPanel === "correct" && (
              <CorrectForm
                item={item}
                units={staff.units}
                people={staff.people}
                intercom={staff.intercom}
                action={staff.correct}
              />
            )}
          </div>
        </>
      )}

      {owner &&
        pending &&
        (item.notMine ? (
          <p className="text-sm text-muted">
            {boothText("Avisaste que no es tuya: la conserjería está revisando para quién es.", term)}
          </p>
        ) : (
          <>
            {item.authorizedLabel && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-4 py-2 text-sm">
                <p>
                  <span className="font-semibold">Autorizaste a</span> {item.authorizedLabel}
                </p>
                <ActionForm action={owner.unauthorize}>
                  <input type="hidden" name="id" value={item.id} />
                  <button type="submit" onClick={() => setOpen(null)} className={buttonClass("secondary", "sm")}>
                    Quitar autorización
                  </button>
                </ActionForm>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {!item.authorizedLabel && (
                <button
                  type="button"
                  onClick={() => toggle("authorize")}
                  aria-expanded={open === "authorize"}
                  aria-controls={panelId}
                  className={buttonClass("secondary", "sm")}
                >
                  Autorizar a otra persona
                </button>
              )}
              <button
                type="button"
                onClick={() => toggle("reject")}
                aria-expanded={open === "reject"}
                aria-controls={panelId}
                className={buttonClass("secondary", "sm")}
              >
                No es mío
              </button>
            </div>
            <div id={panelId} hidden={!ownerPanel} className="rounded-2xl bg-surface p-4">
              {ownerPanel === "authorize" && (
                <AuthorizeForm
                  item={item}
                  action={owner.authorize}
                  hint={boothText(
                    "Para alguien que no vive en tu casa, y solo por esta encomienda. La conserjería le pedirá su documento. Quienes viven contigo no necesitan autorización.",
                    term,
                  )}
                />
              )}
              {ownerPanel === "reject" && (
                <ConfirmForm
                  action={owner.reject}
                  fields={{ id: item.id }}
                  title="¿No es para ti?"
                  text={boothText("La conserjería recibe el aviso y revisa para quién es antes de entregarla.", term)}
                  button="Sí, no es mía"
                />
              )}
            </div>
          </>
        ))}

      {/* * Al corregirla o anotarla, el panel abierto del menú se cierra (cambia su key). */}
      <ActionMenu
        key={[item.title, item.recipientName, item.note].join("|")}
        label={`Opciones de la encomienda de ${item.title}`}
        actions={actions}
      />
    </article>
  );
}
