import type { Permission } from "@/lib/roles";
import type { FeatureKey, ModuleKey, SiteConfig, ToggleKey } from "@/types/site";

/** Módulo del que depende cada sección: apagar el módulo apaga sus secciones. */
export const featureParents: Record<FeatureKey, ModuleKey> = {
  communityDocuments: "community",
  communityInfo: "community",
  communityCommitteeEdits: "community",
  visitorsIdScan: "visitors",
  maintenanceEmails: "maintenance",
  maintenanceSupport: "maintenance",
  residenceCertificate: "maintenance",
  requestsCommitteeCopy: "maintenance",
};

/**
 * Secciones que parten apagadas aunque estén contratadas: se encienden a propósito (ej: dar más
 * permisos al comité). Se guardan aparte, en la lista de encendidas (`enabled_toggles`).
 * ! La base repite esta lista en set_toggle_enabled(): mantenerlas iguales.
 */
export const optInFeatures: readonly FeatureKey[] = ["communityCommitteeEdits"];

export function isOptInToggle(key: ToggleKey): boolean {
  return (optInFeatures as readonly string[]).includes(key);
}

/**
 * Quién enciende o apaga cada interruptor. Por defecto, la gestión (`modules:manage`); los que dan
 * permisos al comité solo la administración, porque el comité no se los da a sí mismo.
 */
const togglePermissions: Partial<Record<ToggleKey, Permission>> = {
  communityCommitteeEdits: "directory:manage",
};

export function togglePermission(key: ToggleKey): Permission {
  return togglePermissions[key] ?? "modules:manage";
}

export type EnabledToggles = {
  modules: Record<ModuleKey, boolean>;
  features: Record<FeatureKey, boolean>;
};

type Contracted = Pick<SiteConfig, "modules" | "features">;

/**
 * Qué está encendido: lo contratado en la config que nadie apagó desde la app (o, si es de las que
 * parten apagadas, que alguien encendió). Una sección además necesita su módulo encendido.
 */
export function resolveToggles(
  contracted: Contracted,
  disabled: readonly string[],
  enabled: readonly string[] = [],
): EnabledToggles {
  const moduleKeys = Object.keys(contracted.modules) as ModuleKey[];
  const modules = Object.fromEntries(
    moduleKeys.map((key) => [key, contracted.modules[key] && !disabled.includes(key)]),
  ) as Record<ModuleKey, boolean>;

  const featureKeys = Object.keys(contracted.features) as FeatureKey[];
  const features = Object.fromEntries(
    featureKeys.map((key) => [
      key,
      contracted.features[key] &&
        (isOptInToggle(key) ? enabled.includes(key) : !disabled.includes(key)) &&
        modules[featureParents[key]],
    ]),
  ) as Record<FeatureKey, boolean>;

  return { modules, features };
}

/** Una clave que se puede encender o apagar: módulo o sección contratados (con su módulo contratado). */
export function isContractedToggle(contracted: Contracted, key: string): key is ToggleKey {
  // * Object.hasOwn y no `in`: `in` también acepta propiedades heredadas como "toString".
  if (Object.hasOwn(contracted.modules, key)) return contracted.modules[key as ModuleKey];
  if (Object.hasOwn(contracted.features, key)) {
    const feature = key as FeatureKey;
    return contracted.features[feature] && contracted.modules[featureParents[feature]];
  }
  return false;
}
