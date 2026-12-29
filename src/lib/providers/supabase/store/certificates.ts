import { compactBase64 } from "@/lib/certificates";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import { formatRut, normalizeRut } from "@/lib/rut";
import type { CertificateDocument, CertificatePerson } from "@/types/content";
import type { CertificatesStore } from "@/lib/store/types";
import { communityId } from "./shared";

/**
 * Las personas de un certificado tal como las copió la base. Su RUT viene sin puntos ("RUT 12345678-5"): se muestra
 * como en el resto de la app.
 */
/** Lo que entregan la emisión y la nueva descarga, como lo usa el PDF. */
function certificateDocumentFrom(data: {
  id: string;
  folio: number;
  code: string;
  unit_label: string;
  people: unknown;
  purpose: string | null;
  issued_at: string;
  expires_at: string;
  community_name: string;
  community_rut: string;
  address: string;
  commune: string;
  company_name: string;
  company_rut: string;
  representative_name: string;
  representative_rut: string;
  validity_days: number;
  signature_base64: string;
  signature_width: number;
  signature_height: number;
  logo_base64: string | null;
  logo_width: number | null;
  logo_height: number | null;
}): CertificateDocument {
  return {
    id: data.id,
    folio: data.folio,
    code: data.code,
    unitLabel: data.unit_label,
    people: certificatePeople(data.people),
    purpose: data.purpose,
    requestedBy: null,
    issuedAt: data.issued_at,
    expiresAt: data.expires_at,
    communityName: data.community_name,
    issuer: {
      communityRut: data.community_rut,
      address: data.address,
      commune: data.commune,
      companyName: data.company_name,
      companyRut: data.company_rut,
      representativeName: data.representative_name,
      representativeRut: data.representative_rut,
      validityDays: data.validity_days,
    },
    // * encode(…, 'base64') de Postgres corta el texto en líneas de 76 caracteres.
    signature: {
      pngBase64: compactBase64(data.signature_base64),
      width: data.signature_width,
      height: data.signature_height,
    },
    logo:
      data.logo_base64 && data.logo_width && data.logo_height
        ? { pngBase64: compactBase64(data.logo_base64), width: data.logo_width, height: data.logo_height }
        : null,
  };
}

function certificatePeople(raw: unknown): CertificatePerson[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { name, document } = item as { name?: unknown; document?: unknown };
    if (typeof name !== "string") return [];
    const rut = typeof document === "string" && document.startsWith("RUT ") ? normalizeRut(document.slice(4)) : null;
    return [{ name, document: rut ? `RUT ${formatRut(rut)}` : typeof document === "string" ? document : null }];
  });
}

/** Certificado de residencia. */
export const certificatesStore: CertificatesStore = {
  async getCertificateIssuer() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("certificate_settings")
      .select(
        "community_rut, address, commune, company_name, company_rut, representative_name, representative_rut, validity_days",
      )
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los datos del certificado", error);
    if (!data) return null;
    return {
      communityRut: data.community_rut,
      address: data.address,
      commune: data.commune,
      companyName: data.company_name,
      companyRut: data.company_rut,
      representativeName: data.representative_name,
      representativeRut: data.representative_rut,
      validityDays: data.validity_days,
    };
  },

  async setCertificateIssuer(issuer) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("save_certificate_settings", {
      p_community_rut: issuer.communityRut,
      p_address: issuer.address,
      p_commune: issuer.commune,
      p_company_name: issuer.companyName,
      p_company_rut: issuer.companyRut,
      p_representative_name: issuer.representativeName,
      p_representative_rut: issuer.representativeRut,
      p_validity_days: issuer.validityDays,
    });
    return error ? changeError("cambiar los datos del certificado", error) : { ok: true };
  },

  async getCertificateSignature() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("certificate_signature_preview").maybeSingle();
    if (error) fail("leer la firma del certificado", error);
    return data ? { pngBase64: compactBase64(data.png_base64), width: data.width, height: data.height } : null;
  },

  async setCertificateSignature(signature) {
    const supabase = await createSupabaseClient();
    // * Los tipos generados no saben que null quita la firma.
    const { error } = await supabase.rpc("set_certificate_signature", {
      p_png_base64: (signature?.pngBase64 ?? null) as string,
      p_width: (signature?.width ?? null) as number,
      p_height: (signature?.height ?? null) as number,
    });
    return error ? changeError("cambiar la firma del certificado", error) : { ok: true };
  },

  async getCertificateLogo() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("certificate_logo_preview").maybeSingle();
    if (error) fail("leer el logo del certificado", error);
    return data ? { pngBase64: compactBase64(data.png_base64), width: data.width, height: data.height } : null;
  },

  async setCertificateLogo(logo) {
    const supabase = await createSupabaseClient();
    // * Los tipos generados no saben que null quita el logo.
    const { error } = await supabase.rpc("set_certificate_logo", {
      p_png_base64: (logo?.pngBase64 ?? null) as string,
      p_width: (logo?.width ?? null) as number,
      p_height: (logo?.height ?? null) as number,
    });
    return error ? changeError("cambiar el logo del certificado", error) : { ok: true };
  },

  async issueResidenceCertificate({ unitId, personIds, purpose }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .rpc("issue_residence_certificate", { p_unit_id: unitId, p_person_ids: personIds, p_purpose: purpose ?? "" })
      .single();
    // * 42501: sin permiso o la sección apagada; 22023: personas ajenas o faltan datos. La base explica el motivo.
    if (error) {
      if (error.code === "42501" || error.code === "22023") return { ok: false, message: error.message };
      fail("emitir el certificado de residencia", error);
    }
    return { ok: true, document: certificateDocumentFrom({ ...data, purpose: purpose?.trim() || null }) };
  },

  async getUnitCertificates(unitId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_residence_certificates", { p_unit_id: unitId });
    if (error) fail("leer los certificados de la vivienda", error);
    return (data ?? []).map((row) => ({
      id: row.id,
      folio: row.folio,
      unitLabel: row.unit_label,
      people: certificatePeople(row.people),
      purpose: row.purpose,
      issuedAt: row.issued_at,
      expiresAt: row.expires_at,
    }));
  },

  async getCertificateDocument(certificateId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("residence_certificate_document", { p_id: certificateId }).single();
    // * 42501: no es de su vivienda o la sección apagada; 22023: venció o faltan datos. La base explica el motivo.
    if (error) {
      if (error.code === "42501" || error.code === "22023") return { ok: false, message: error.message };
      fail("descargar otra vez el certificado de residencia", error);
    }
    return { ok: true, document: certificateDocumentFrom(data) };
  },

  async verifyResidenceCertificate(code) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("verify_residence_certificate", { p_code: code }).maybeSingle();
    if (error) fail("verificar el certificado de residencia", error);
    if (!data) return null;
    return {
      folio: data.folio,
      communityName: data.community_name,
      unitLabel: data.unit_label,
      names: data.names,
      issuedAt: data.issued_at,
      expiresAt: data.expires_at,
    };
  },

  async getIssuedCertificates(limit) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("residence_certificates")
      .select(
        "id, folio, code, unit_label, people, purpose, issued_at, expires_at, requester:people!residence_certificates_requested_by_fkey(full_name)",
      )
      .eq("community_id", communityId)
      .order("folio", { ascending: false })
      .limit(limit);
    if (error) fail("leer los certificados emitidos", error);
    return data.map((row) => ({
      id: row.id,
      folio: row.folio,
      code: row.code,
      unitLabel: row.unit_label,
      people: certificatePeople(row.people),
      purpose: row.purpose,
      requestedBy: row.requester?.full_name ?? null,
      issuedAt: row.issued_at,
      expiresAt: row.expires_at,
    }));
  },
};
