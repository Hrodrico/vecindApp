import type { FeatureKey, ModuleKey, SiteConfig, ToggleKey } from "@/types/site";

/** Módulo del que depende cada sección: apagar el módulo apaga sus secciones. */
export const featureParents: Record<FeatureKey, ModuleKey> = {
  communityDocuments: "community",
  communityInfo: "community",
  visitorsIdScan: "visitors",
  maintenanceEmails: "maintenance",
  maintenanceSupport: "maintenance",
  residenceCertificate: "maintenance",
  requestsCommitteeCopy: "maintenance",
};

export type EnabledToggles = {
  modules: Record<ModuleKey, boolean>;
  features: Record<FeatureKey, boolean>;
};

type Contracted = Pick<SiteConfig, "modules" | "features">;

/**
 * Qué está encendido: lo contratado en la config que nadie apagó desde la app. Una sección
 * además necesita su módulo encendido.
 */
export function resolveToggles(contracted: Contracted, disabled: readonly string[]): EnabledToggles {
  const moduleKeys = Object.keys(contracted.modules) as ModuleKey[];
  const modules = Object.fromEntries(
    moduleKeys.map((key) => [key, contracted.modules[key] && !disabled.includes(key)]),
  ) as Record<ModuleKey, boolean>;

  const featureKeys = Object.keys(contracted.features) as FeatureKey[];
  const features = Object.fromEntries(
    featureKeys.map((key) => [
      key,
      contracted.features[key] && !disabled.includes(key) && modules[featureParents[key]],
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
