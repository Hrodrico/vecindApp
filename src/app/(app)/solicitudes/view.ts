import { moduleHrefs } from "@/lib/navigation";

/** Solicitudes (módulo `maintenance`): agrupa Mantención y el Certificado de residencia. */
export const REQUESTS_HREF = moduleHrefs.maintenance;
export const CERTIFICATE_HREF = `${REQUESTS_HREF}/certificado-residencia`;
export const CERTIFICATE_TITLE = "Certificado de residencia";
