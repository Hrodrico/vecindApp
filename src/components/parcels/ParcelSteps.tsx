import type { Ref } from "react";
import { noResidentsText } from "@/lib/intercom";
import { courierLabel, packagesLabel, type ParcelFormFields } from "@/lib/parcels";
import type { ParcelCourier } from "@/types/site";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { FormMessage } from "@/components/ui/FormMessage";
import { CheckCircleIcon } from "@/components/ui/icons";
import { ContactButtons } from "./ContactButtons";
import type { ExpectedHint, ParcelContact, ParcelPersonOption } from "./types";

export type ParcelStatus = { status: "idle" } | { status: "error" | "working"; message: string };

type ConfirmProps = {
  /** El título recibe el foco al llegar a este paso. */
  headingRef: Ref<HTMLHeadingElement>;
  unitLabel: string;
  values: ParcelFormFields;
  person?: ParcelPersonOption;
  /** A quiénes les llega el aviso: el destinatario o, si no es de la casa, sus titulares. */
  notified: ParcelPersonOption[];
  couriers: ParcelCourier[];
  /** Una que el destinatario pidió no recibir y calza con esta. */
  rejected?: ExpectedHint;
  intercom: boolean;
  status: ParcelStatus;
  onConfirm: () => void;
  onEdit: () => void;
};

/** Paso 2: el resumen grande (casa y nombre) antes de guardar y avisar. */
export function ParcelConfirm({
  headingRef,
  unitLabel,
  values,
  person,
  notified,
  couriers,
  rejected,
  intercom,
  status,
  onConfirm,
  onEdit,
}: ConfirmProps) {
  const letter = values.letter === "on";
  const working = status.status === "working";
  return (
    <div className="space-y-4">
      <h3 ref={headingRef} tabIndex={-1} className="font-semibold outline-none">
        Revisa antes de avisar
      </h3>
      <div className="space-y-1 rounded-2xl border-2 border-primary bg-background p-5">
        <p className="text-3xl font-bold tracking-tight">{unitLabel}</p>
        <p className="text-xl font-semibold">{person?.name ?? values.recipientName}</p>
        <p>
          {packagesLabel(
            Number(values.packages),
            courierLabel(couriers, values.courier, values.courierOther.trim()),
            letter,
          )}
          {values.description.trim() && ` · ${values.description.trim()}`}
        </p>
        {!letter && (values.fragile || values.refrigerated) && (
          <p className="font-semibold">
            {[values.fragile && "Frágil", values.refrigerated && "Refrigerada"].filter(Boolean).join(" · ")}
          </p>
        )}
        <p className="pt-2 text-sm text-muted">
          {notified.length
            ? `El aviso le llega solo a ${notified.map((option) => option.name).join(" y ")}.`
            : `La casa no tiene titulares en la app: ${noResidentsText(intercom)}.`}
        </p>
      </div>
      {rejected && (
        <Alert severity="warning">
          <p className="font-semibold">{rejected.label}</p>
          <p className="mt-0.5">Si es esa, no la recibas. Regístrala solo si es otra.</p>
        </Alert>
      )}
      <FormMessage state={status} reserveSpace />
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" disabled={working} onClick={onConfirm} className={buttonClass("primary")}>
          {working ? "Registrando…" : "Confirmar y avisar"}
        </button>
        <button type="button" disabled={working} onClick={onEdit} className={buttonClass("secondary")}>
          Corregir
        </button>
      </div>
    </div>
  );
}

type DoneProps = {
  headingRef: Ref<HTMLHeadingElement>;
  unitLabel: string;
  contacts: ParcelContact[];
  photoSrc?: string;
  intercom: boolean;
  /** Registrar otra, para la misma casa o para otra. */
  onAnother: (sameUnit: boolean) => void;
};

/** Paso 3: quedó registrada; avisar por WhatsApp o seguir con otra. */
export function ParcelDone({ headingRef, unitLabel, contacts, photoSrc, intercom, onAnother }: DoneProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <CheckCircleIcon aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
        <div>
          <h3 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
            Registrada para {unitLabel}
          </h3>
          <p className="text-sm text-muted">
            {contacts.length
              ? `${contacts.map((contact) => contact.name).join(" y ")} ya tiene${contacts.length > 1 ? "n" : ""} el aviso en la app. Si quieres, avísale también por WhatsApp.`
              : `Nadie de la casa recibió el aviso en la app: ${noResidentsText(intercom)}.`}
          </p>
        </div>
      </div>
      {contacts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <ContactButtons contacts={contacts} photoSrc={photoSrc} intercom={intercom} />
        </div>
      )}
      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row">
        <button type="button" onClick={() => onAnother(true)} className={buttonClass("secondary")}>
          Registrar otra para {unitLabel}
        </button>
        <button type="button" onClick={() => onAnother(false)} className={buttonClass("primary")}>
          Registrar para otra casa
        </button>
      </div>
    </div>
  );
}
