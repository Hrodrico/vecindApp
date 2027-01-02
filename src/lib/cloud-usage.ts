import type { CloudUsage } from "@/types/content";

/**
 * * Límites del plan gratis de Supabase. Si el condominio pasa a un plan pagado, se cambian aquí.
 * ! La transferencia mensual (5 GB, que también consumen las fotos) no se puede medir desde la app:
 * ! se ve en el panel de Supabase → Usage.
 */
export const CLOUD_LIMITS = { databaseBytes: 500_000_000, storageBytes: 1_000_000_000 };

/** Desde qué parte del límite se avisa. */
export const CLOUD_WARNING_RATIO = 0.8;

export type CloudMeter = {
  label: string;
  usedBytes: number;
  limitBytes: number;
  /** Porcentaje usado, de 0 a 100 (puede pasar de 100). */
  percent: number;
  warning: boolean;
  /** Detalle bajo la barra (ej: cuánto es del muro y cuánto de mantención). */
  detail?: string;
};

/** "12,3 MB" o "1,02 GB": una cifra decimal, como se lee en el panel de Supabase. */
export function formatCloudBytes(bytes: number): string {
  const format = (value: number) => value.toLocaleString("es-CL", { maximumFractionDigits: 1 });
  if (bytes >= 1_000_000_000) return `${format(bytes / 1_000_000_000)} GB`;
  if (bytes >= 1_000_000) return `${format(bytes / 1_000_000)} MB`;
  return `${format(bytes / 1_000)} KB`;
}

function meter(label: string, usedBytes: number, limitBytes: number, detail?: string): CloudMeter {
  const ratio = usedBytes / limitBytes;
  return {
    label,
    usedBytes,
    limitBytes,
    percent: Math.round(ratio * 1000) / 10,
    warning: ratio >= CLOUD_WARNING_RATIO,
    detail,
  };
}

/** Las fotos (lo que se llena primero) y la base, cada una contra su límite. */
export function cloudMeters(usage: CloudUsage, limits = CLOUD_LIMITS): CloudMeter[] {
  return [
    meter(
      "Fotos",
      usage.wallBytes +
        usage.maintenanceBytes +
        usage.petsBytes +
        usage.parcelsBytes +
        usage.announcementsBytes +
        usage.logbookBytes +
        usage.conciergesBytes,
      limits.storageBytes,
      [
        `Muro: ${formatCloudBytes(usage.wallBytes)}`,
        `Mantención: ${formatCloudBytes(usage.maintenanceBytes)}`,
        usage.petsBytes > 0 && `Mascotas: ${formatCloudBytes(usage.petsBytes)}`,
        usage.parcelsBytes > 0 && `Encomiendas: ${formatCloudBytes(usage.parcelsBytes)}`,
        usage.announcementsBytes > 0 && `Avisos: ${formatCloudBytes(usage.announcementsBytes)}`,
        usage.logbookBytes > 0 && `Libro de novedades: ${formatCloudBytes(usage.logbookBytes)}`,
        usage.conciergesBytes > 0 && `Conserjes: ${formatCloudBytes(usage.conciergesBytes)}`,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    meter("Base de datos", usage.databaseBytes, limits.databaseBytes),
  ];
}
