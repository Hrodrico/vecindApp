"use client";

import { useActionState, useState, type FormEvent } from "react";
import type { CertificateImage, CertificateIssuer } from "@/types/content";
import { idle, type ActionResult, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { RutField } from "@/components/ui/RutField";
import {
  CertificateImageField,
  type CertificateImageChange,
  type CertificateImageTexts,
} from "./CertificateImageField";

type ImageProps = { image: CertificateImage | null; texts: CertificateImageTexts; maxWidth: number };

type Props = {
  issuer: CertificateIssuer | null;
  /** RUT ya con puntos para mostrarlos ("76.123.456-7"). */
  ruts: Pick<CertificateIssuer, "companyRut" | "representativeRut" | "communityRut"> | null;
  defaultValidityDays: number;
  minValidityDays: number;
  maxValidityDays: number;
  /** La firma (obligatoria) y el logo de la administración (opcional), con su peso máximo. */
  signature: ImageProps;
  logo: ImageProps;
  maxImageBytes: number;
  /**
   * Recibe cada campo por su nombre (`companyName`, `companyRut`…), `validityDays`, la firma nueva en `signature`
   * (si se eligió) y el logo en `logoMode` (`keep`, `replace` o `remove`) con `logo`.
   */
  action: ResultAction;
};

const MISSING_SIGNATURE = "Falta la firma del representante legal: sin ella el PDF no se emite.";
const keep: CertificateImageChange = { kind: "keep" };

/**
 * Los datos del PDF del certificado en un solo formulario: la empresa, su representante legal y la comunidad, cuánto
 * vale, la firma y el logo. Un solo botón guarda todo y revisa antes que la firma esté.
 */
export function CertificateSettingsForm({
  issuer,
  ruts,
  defaultValidityDays,
  minValidityDays,
  maxValidityDays,
  signature,
  logo,
  maxImageBytes,
  action,
}: Props) {
  const [signatureChange, setSignatureChange] = useState<CertificateImageChange>(keep);
  const [logoChange, setLogoChange] = useState<CertificateImageChange>(keep);
  const [signatureError, setSignatureError] = useState<string | undefined>();
  // * Guardado, las imágenes vuelven a "lo guardado"; con un error, lo elegido sigue para reintentar.
  const [state, formAction, pending] = useActionState(async (previous: ActionResult, formData: FormData) => {
    const result = await action(previous, formData);
    if (result.status === "success") {
      setSignatureChange(keep);
      setLogoChange(keep);
    }
    return result;
  }, idle);

  function check(event: FormEvent<HTMLFormElement>) {
    // * La firma no es un campo del navegador: se revisa aquí, como el "requerido" de los demás.
    if (!signature.image && signatureChange.kind !== "replace") {
      event.preventDefault();
      setSignatureError(MISSING_SIGNATURE);
    }
  }

  return (
    <form action={formAction} onSubmit={check} className="space-y-6">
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
        <div className="grid gap-4 sm:grid-cols-2">
          <RutField
            id="issuer-community-rut"
            name="communityRut"
            label="RUT de la comunidad"
            defaultValue={ruts?.communityRut ?? ""}
            inputMode="text"
            autoComplete="off"
            required
          />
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
            required
          />
        </div>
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

      <CertificateImageField
        image={signature.image}
        change={signatureChange}
        onChange={(change) => {
          setSignatureChange(change);
          setSignatureError(undefined);
        }}
        texts={signature.texts}
        maxWidth={signature.maxWidth}
        maxBytes={maxImageBytes}
        error={signatureError}
      />
      {signatureChange.kind === "replace" && (
        <input type="hidden" name="signature" value={signatureChange.image.pngBase64} />
      )}

      <CertificateImageField
        image={logo.image}
        change={logoChange}
        onChange={setLogoChange}
        texts={logo.texts}
        maxWidth={logo.maxWidth}
        maxBytes={maxImageBytes}
      />
      <input type="hidden" name="logoMode" value={logoChange.kind} />
      {logoChange.kind === "replace" && <input type="hidden" name="logo" value={logoChange.image.pngBase64} />}

      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : "Guardar datos del certificado"}
      </button>
    </form>
  );
}
