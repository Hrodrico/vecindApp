import type { RetentionKey, RetentionSettings } from "@/types/content";

/**
 * * Plazos de conservación: cuánto se guarda cada dato personal antes de borrarse solo (pg_cron). La Ley 21.719
 * * no fija meses: pide un plazo proporcional e informarlo. Cada condominio elige entre estas opciones;
 * * la base repite la lista en la restricción de cada columna.
 */
export const RETENTION_OPTIONS = [12, 18, 24, 36] as const;
/** Las notificaciones y las encomiendas se acumulan rápido y no sirven pasado un tiempo: plazos más cortos. */
export const SHORT_RETENTION_OPTIONS = [3, 6, 12] as const;
export const DEFAULT_NOTIFICATION_MONTHS = 6;
export const DEFAULT_RETENTION_MONTHS = 18;
/**
 * * La auditoría y las personas dadas de baja, 24: con plazos iguales, a los 2 años de irse no queda ningún dato
 * * de la persona (la auditoría también los copia). Y 24 cubre un año completo de reclamos en la asamblea anual.
 */
export const DEFAULT_AUDIT_MONTHS = 24;
export const DEFAULT_INACTIVE_PEOPLE_MONTHS = 24;
/** Las fotos son lo que más espacio ocupa (Storage del plan gratis: 1 GB). */
export const DEFAULT_MAINTENANCE_PHOTOS_MONTHS = 12;
/** Mascotas dadas de baja (murió o se fue): con sus fotos. */
export const DEFAULT_PETS_MONTHS = 12;

/**
 * * Encomiendas entregadas o cerradas: alcanza para un reclamo a la empresa de despacho. Son las que más fotos
 * * suman al año (Storage del plan gratis: 1 GB), por eso parten en el plazo más corto.
 */
export const DEFAULT_PARCELS_MONTHS = 3;

/** Avisos de la conserjería y la administración: un año cubre hasta la asamblea siguiente. */
export const DEFAULT_ANNOUNCEMENTS_MONTHS = 12;

/** Libro de novedades: como la auditoría, un reclamo puede volver a discutirse en la asamblea del año siguiente. */
export const DEFAULT_LOGBOOK_MONTHS = 24;

/** Certificados de residencia emitidos: desde que vencen; un año alcanza para revisar uno que alguien presentó. */
export const DEFAULT_CERTIFICATES_MONTHS = 12;

export const retentionKeys: RetentionKey[] = [
  "visitors",
  "frequentVisitors",
  "reservations",
  "maintenancePhotos",
  "pets",
  "parcels",
  "announcements",
  "logbook",
  "certificates",
  "inactivePeople",
  "audit",
  "notifications",
];

/** Qué se borra con cada plazo, para quien lo elige (y el aviso de privacidad). */
export const retentionLabels: Record<RetentionKey, { label: string; description: string }> = {
  visitors: {
    label: "Registro de visitas",
    description:
      "Ingresos y salidas: nombre, RUT o documento, teléfono y patente de cada visita, y la autorización previa con que entró. Las autorizaciones que nadie usó se borran a los 30 días.",
  },
  frequentVisitors: {
    label: "Visitas frecuentes rechazadas o dadas de baja",
    description:
      "Las aprobadas no vencen: siguen hasta que la vivienda las da de baja o quien la pidió deja el condominio. Se borra solo el registro de las rechazadas y las ya dadas de baja.",
  },
  reservations: {
    label: "Reservas de estacionamientos",
    description: "Se borra el detalle de cada reserva; queda solo el resumen de uso por vivienda y mes.",
  },
  maintenancePhotos: {
    label: "Fotos de solicitudes cerradas",
    description:
      "Fotos de las solicitudes de mantención resueltas o descartadas. La solicitud y su historial se conservan; las fotos del muro no se borran.",
  },
  pets: {
    label: "Mascotas dadas de baja",
    description:
      "Pasado el plazo se borran la ficha y las fotos de la mascota que murió o se fue del condominio, y los avisos ya cerrados a la casa de cualquier mascota.",
  },
  parcels: {
    label: "Encomiendas entregadas o cerradas",
    description:
      "Destinatario, quién la retiró y la foto del paquete. Las que siguen por entregar no se borran; las notas y los autorizados se borran con cada una.",
  },
  announcements: {
    label: "Avisos",
    description:
      "Pasado el plazo desde el último día en que se mostró, se borran el aviso, sus fotos, su documento y el registro de quién lo leyó.",
  },
  logbook: {
    label: "Libro de novedades",
    description:
      "Pasado el plazo desde que ocurrió, se borran el registro, sus fotos, sus correcciones y la respuesta a un reclamo.",
  },
  certificates: {
    label: "Certificados de residencia",
    description:
      "Pasado el plazo desde que vencen, se borra el registro de cada certificado emitido: folio, vivienda, nombres, RUT y motivo. Desde ahí su código ya no se puede verificar.",
  },
  inactivePeople: {
    label: "Personas dadas de baja",
    description:
      'Pasado el plazo se borran la persona y su cuenta. Sus reservas, publicaciones y solicitudes se conservan sin su nombre ("Ex residente").',
  },
  audit: {
    label: "Auditoría",
    description: "Quién creó, cambió o borró cada dato, con los datos antes y después.",
  },
  notifications: {
    label: "Notificaciones",
    description: "Los avisos de la campana de cada persona, leídos o no.",
  },
};

/** Las opciones de cada plazo (en meses). */
export function retentionOptions(key: RetentionKey): readonly number[] {
  return key === "notifications" || key === "parcels" ? SHORT_RETENTION_OPTIONS : RETENTION_OPTIONS;
}

export const defaultRetention = (): RetentionSettings => ({
  reservations: DEFAULT_RETENTION_MONTHS,
  visitors: DEFAULT_RETENTION_MONTHS,
  frequentVisitors: DEFAULT_RETENTION_MONTHS,
  audit: DEFAULT_AUDIT_MONTHS,
  inactivePeople: DEFAULT_INACTIVE_PEOPLE_MONTHS,
  maintenancePhotos: DEFAULT_MAINTENANCE_PHOTOS_MONTHS,
  notifications: DEFAULT_NOTIFICATION_MONTHS,
  pets: DEFAULT_PETS_MONTHS,
  parcels: DEFAULT_PARCELS_MONTHS,
  announcements: DEFAULT_ANNOUNCEMENTS_MONTHS,
  logbook: DEFAULT_LOGBOOK_MONTHS,
  certificates: DEFAULT_CERTIFICATES_MONTHS,
});

export const isRetentionOption = (key: RetentionKey, months: number): boolean => retentionOptions(key).includes(months);

export const monthsLabel = (months: number) => `${months} meses`;

/** Valida los plazos que llegan del formulario: cada uno debe ser una de las opciones. */
export function parseRetention(
  read: (key: RetentionKey) => string | null,
): { ok: true; settings: RetentionSettings } | { ok: false; message: string } {
  const settings = defaultRetention();
  for (const key of retentionKeys) {
    const months = Number(read(key));
    if (!isRetentionOption(key, months))
      return {
        ok: false,
        message: `Elige un plazo para "${retentionLabels[key].label}": ${retentionOptions(key).join(", ")} meses.`,
      };
    settings[key] = months;
  }
  return { ok: true, settings };
}

/** Plazos que cambiaron, para el mensaje de éxito ("Registro de visitas: 24 meses"). */
export function retentionChanges(before: RetentionSettings, after: RetentionSettings): string[] {
  return retentionKeys
    .filter((key) => before[key] !== after[key])
    .map((key) => `${retentionLabels[key].label}: ${monthsLabel(after[key])}`);
}
