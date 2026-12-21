"use client";

import { useActionState } from "react";
import type { CertificateIssuer } from "@/types/content";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { RutField } from "@/components/ui/RutField";

type Props = {
  issuer: CertificateIssuer | null;
  /** RUT ya con puntos para mostrarlos ("76.123.456-7"). */
  ruts: Pick<CertificateIssuer, "companyRut" | "representativeRut" | "communityRut"> | null;
  defaultValidityDays: number;
  minValidityDays: number;
  maxValidityDays: number;
  /** Recibe cada campo por su nombre (`companyName`, `companyRut`…) y `validityDays`. */
  action: ResultAction;
};

/** Quién emite el certificado en PDF: la empresa, su representante legal y la comunidad, y cuánto vale. */
export function CertificateIssuerForm({
  issuer,
  ruts,
  defaultValidityDays,
  minValidityDays,
  maxValidityDays,
  action,
}: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  return (
    <form action={formAction} className="space-y-4">
      <fieldset className="space-y-4">
        <legend className="mb-1 font-semibold">Empresa administradora</legend>
        <TextField
          id="issuer-company"
          name="companyName"
          label="Nombre"
          defaultValue={issuer?.companyName ?? ""}
          maxLength={120}
          autoComplete="organization"
          required
        />
        <RutField
          id="issuer-company-rut"
          name="companyRut"
          label="RUT de la empresa"
          defaultValue={ruts?.companyRut ?? ""}
          inputMode="text"
          autoComplete="off"
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="issuer-representative"
            name="representativeName"
            label="Representante legal"
            defaultValue={issuer?.representativeName ?? ""}
            maxLength={120}
            autoComplete="off"
            hint="Quien firma el certificado."
            required
          />
          <RutField
            id="issuer-representative-rut"
            name="representativeRut"
            label="RUT del representante legal"
            defaultValue={ruts?.representativeRut ?? ""}
            inputMode="text"
            autoComplete="off"
            required
          />
        </div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-1 font-semibold">Comunidad</legend>
        <RutField
          id="issuer-community-rut"
          name="communityRut"
          label="RUT de la comunidad"
          defaultValue={ruts?.communityRut ?? ""}
          inputMode="text"
          autoComplete="off"
          required
        />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField
            id="issuer-address"
            name="address"
            label="Dirección del condominio"
            defaultValue={issuer?.address ?? ""}
            maxLength={200}
            autoComplete="street-address"
            required
          />
          <TextField
            id="issuer-commune"
            name="commune"
            label="Comuna"
            defaultValue={issuer?.commune ?? ""}
            maxLength={80}
            autoComplete="address-level2"
            required
          />
        </div>
      </fieldset>
      <TextField
        id="issuer-validity"
        name="validityDays"
        type="number"
        label="Vigencia (días)"
        defaultValue={issuer?.validityDays ?? defaultValidityDays}
        min={minValidityDays}
        max={maxValidityDays}
        inputMode="numeric"
        hint={`Desde que se emite. De ${minValidityDays} a ${maxValidityDays} días.`}
        className="sm:max-w-48"
        required
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : "Guardar datos"}
      </button>
    </form>
  );
}
