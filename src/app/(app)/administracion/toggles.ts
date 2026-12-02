import { site } from "@/lib/site";
import type { FeatureKey, ModuleKey, ToggleKey } from "@/types/site";

/** Nombre y efecto de cada sección; se muestran bajo su módulo. */
export const features: Record<FeatureKey, { label: string; description: string }> = {
  communityDocuments: {
    label: "Documentos y formularios",
    description: "Enlaces al reglamento, censos y formularios.",
  },
  communityInfo: {
    label: "Información útil",
    description: "Trámites y avisos prácticos, como el certificado de residencia.",
  },
  visitorsIdScan: {
    label: "Escanear cédula",
    description:
      "Al registrar una visita, conserjería escanea el QR de la cédula con la cámara y el RUT se llena solo.",
  },
};

/** Nombre de un módulo o sección para los mensajes, ej: "Escanear cédula". */
export function toggleLabel(key: ToggleKey): string {
  return key in site.labels ? site.labels[key as ModuleKey] : features[key as FeatureKey].label;
}
