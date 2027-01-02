import { can, type Actor, type Permission } from "@/lib/roles";
import type { Resident } from "@/types/content";
import type { FeatureKey, ModuleKey, SiteConfig, ToggleKey } from "@/types/site";

/**
 * Módulo del que depende cada sección: apagar el módulo apaga sus secciones. `null`: no depende de
 * ningún módulo (ej: que el comité edite patentes, que sirven a estacionamientos y a visitas).
 */
export const featureParents: Record<FeatureKey, ModuleKey | null> = {
  parkingPassCard: "parking",
  parkingWorkPermit: "parking",
  communityDocuments: "community",
  communityInfo: "community",
  communityCommitteeEdits: "community",
  visitorsIdScan: "visitors",
  visitorsFrequent: "visitors",
  visitorsPass: "visitors",
  maintenanceSupport: "maintenance",
  residenceCertificate: "maintenance",
  residenceCertificatePdf: "maintenance",
  requestsCommitteeCopy: "maintenance",
  committeeVehicles: null,
  // * Permisos del comité (Administración → Comité): valen solo para sus responsables.
  committeeModules: null,
  committeeWall: "wall",
  committeeMaintenance: "maintenance",
  committeePets: "pets",
  committeeAnnouncements: "announcements",
  committeeLogbook: "logbook",
  // * Avisos de Mi Perfil, que no es un módulo.
  contactChangeConcierge: null,
  // * Ingreso seguro: es de la app entera, no de un módulo.
  loginPasskey: null,
  loginTotp: null,
  // * Los correos de avisos son de la app entera; las notificaciones en la app siempre llegan.
  emailNotices: null,
  // * Avisos al celular (push): copias de algunas notificaciones, en toda la app.
  pushNotices: null,
  // * Cómo avisa la caseta a quien no tiene celular.
  intercom: null,
  // * Conserje de turno: identifica a quien usa la cuenta compartida de la caseta, en toda la app.
  conciergeShift: null,
  // * La huella depende del conserje de turno, no de un módulo (ver featureRequires).
  conciergeFingerprint: null,
  // * Que los vecinos vean quién está de turno: también depende del conserje de turno.
  conciergeOnDuty: null,
  conciergeCommitteeManage: null,
  // * Que la caseta vea el muro y las solicitudes: dependen de su módulo.
  conciergeWall: "wall",
  conciergeMaintenance: "maintenance",
};

/**
 * Secciones que dependen de otra sección y no de un módulo: apagar la otra las apaga, pero cada una recuerda su
 * propio estado (ej: la huella de cada conserje necesita el conserje de turno).
 */
export const featureRequires: Partial<Record<FeatureKey, FeatureKey>> = {
  conciergeFingerprint: "conciergeShift",
  conciergeOnDuty: "conciergeShift",
  // * El PDF es otra forma de pedir el certificado: sin la solicitud no hay PDF.
  residenceCertificatePdf: "residenceCertificate",
};

/** Encendida si su módulo lo está (o si no depende de ninguno). */
function parentEnabled(modules: Record<ModuleKey, boolean>, key: FeatureKey): boolean {
  const parent = featureParents[key];
  return parent === null || modules[parent];
}

/**
 * Secciones que parten apagadas aunque estén contratadas: se encienden a propósito (ej: dar más
 * permisos al comité). Se guardan aparte, en la lista de encendidas (`enabled_toggles`).
 * ! La base repite esta lista en set_toggle_enabled(): mantenerlas iguales.
 */
export const optInFeatures: readonly FeatureKey[] = [
  "communityCommitteeEdits",
  "committeeVehicles",
  "committeeModules",
  "committeeAnnouncements",
  "committeeLogbook",
  "contactChangeConcierge",
  "loginPasskey",
  "loginTotp",
  "conciergeShift",
  "conciergeFingerprint",
  "conciergeOnDuty",
  "conciergeCommitteeManage",
  "conciergeWall",
  "conciergeMaintenance",
  "pushNotices",
  "intercom",
  "residenceCertificatePdf",
];

export function isOptInToggle(key: ToggleKey): boolean {
  return (optInFeatures as readonly string[]).includes(key);
}

/**
 * Quién enciende o apaga cada interruptor. Por defecto, la gestión (`modules:manage`); los que dan
 * permisos al comité solo la administración, porque el comité no se los da a sí mismo.
 */
const togglePermissions: Partial<Record<ToggleKey, Permission>> = {
  communityCommitteeEdits: "committee:manage",
  committeeVehicles: "committee:manage",
  committeeModules: "committee:manage",
  committeeWall: "committee:manage",
  committeeMaintenance: "committee:manage",
  committeePets: "committee:manage",
  committeeAnnouncements: "committee:manage",
  committeeLogbook: "committee:manage",
  // * Enviar datos de los vecinos a más personas lo decide la administración.
  contactChangeConcierge: "residents:manage",
  // * El ingreso depende del dominio y del panel de Supabase: lo decide quien mantiene la app.
  loginPasskey: "security:manage",
  loginTotp: "security:manage",
  // * Necesitan claves en Vercel y en Supabase: los decide quien mantiene la app.
  pushNotices: "security:manage",
  // * Los correos de avisos afectan a todos: los decide la administración, no el comité.
  emailNotices: "residents:manage",
  intercom: "residents:manage",
  // * Conserje de turno: lo deciden la administración y el super administrador; el comité, solo si lo habilitan.
  conciergeShift: "residents:manage",
  conciergeFingerprint: "residents:manage",
  conciergeOnDuty: "residents:manage",
  conciergeCommitteeManage: "committee:manage",
  // * Lo que ve la caseta lo decide la administración.
  conciergeWall: "residents:manage",
  conciergeMaintenance: "residents:manage",
  // * Que un residente use un estacionamiento de visitas lo decide la administración.
  parkingWorkPermit: "residents:manage",
  // * El PDF lleva la firma de la administración: lo decide ella.
  residenceCertificatePdf: "certificates:manage",
};

export function togglePermission(key: ToggleKey): Permission {
  return togglePermissions[key] ?? "modules:manage";
}

export type EnabledToggles = {
  modules: Record<ModuleKey, boolean>;
  features: Record<FeatureKey, boolean>;
};

export type Contracted = Pick<SiteConfig, "modules" | "features">;

/** Lo que se contrata por separado: los módulos y las secciones de más valor. */
export const planKeys = [
  "parking",
  "wall",
  "visitors",
  "community",
  "maintenance",
  "pets",
  "parcels",
  "announcements",
  "logbook",
  "visitorsIdScan",
  "visitorsPass",
  "conciergeShift",
] as const satisfies readonly ToggleKey[];
export type PlanKey = (typeof planKeys)[number];

export function isPlanKey(key: string): key is PlanKey {
  return (planKeys as readonly string[]).includes(key);
}

/**
 * Lo que el condominio contrató: lo que ofrece la config menos lo que el super administrador no ha activado. Lo que
 * queda fuera no lo ve nadie más, tampoco la administración. Sin `plan` (fila sin configurar), todo lo de la config.
 * ! La base repite `planKeys` en plan_keys() y apaga lo que queda fuera (guard_community_plan()).
 */
export function contractedToggles(config: Contracted, plan: readonly string[] | undefined): Contracted {
  if (!plan) return config;
  const within = <K extends ToggleKey>(values: Record<K, boolean>) =>
    Object.fromEntries(
      (Object.entries(values) as [K, boolean][]).map(([key, on]) => [
        key,
        on && (!isPlanKey(key) || plan.includes(key)),
      ]),
    ) as Record<K, boolean>;
  return { modules: within(config.modules), features: within(config.features) };
}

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
  const own = Object.fromEntries(
    featureKeys.map((key) => [
      key,
      contracted.features[key] &&
        (isOptInToggle(key) ? enabled.includes(key) : !disabled.includes(key)) &&
        parentEnabled(modules, key),
    ]),
  ) as Record<FeatureKey, boolean>;
  const features = Object.fromEntries(
    featureKeys.map((key) => {
      const required = featureRequires[key];
      return [key, own[key] && (!required || own[required])];
    }),
  ) as Record<FeatureKey, boolean>;

  return { modules, features };
}

/** Una clave que se puede encender o apagar: módulo o sección contratados (con su módulo contratado). */
export function isContractedToggle(contracted: Contracted, key: string): key is ToggleKey {
  // * Object.hasOwn y no `in`: `in` también acepta propiedades heredadas como "toString".
  if (Object.hasOwn(contracted.modules, key)) return contracted.modules[key as ModuleKey];
  if (Object.hasOwn(contracted.features, key)) {
    const feature = key as FeatureKey;
    const parent = featureParents[feature];
    const required = featureRequires[feature];
    return (
      contracted.features[feature] &&
      (parent === null || contracted.modules[parent]) &&
      (!required || contracted.features[required])
    );
  }
  return false;
}

/**
 * Módulos que la caseta ve solo si la administración lo enciende: son espacios de la comunidad (publicaciones,
 * comentarios, reclamos) donde pueden aparecer comentarios sobre el propio personal, y a la caseta no le aportan.
 */
const conciergeOptIn: Partial<Record<ModuleKey, FeatureKey>> = {
  wall: "conciergeWall",
  maintenance: "conciergeMaintenance",
};

/** Módulos de toda la comunidad: lo único que ve el dueño que arrendó su casa. */
const communityModules: readonly ModuleKey[] = ["wall", "announcements", "community"];

/** Los demás son de la casa: sin vivir en ninguna, solo los ve quien los gestiona (ej: un responsable del comité). */
const managePermissions: Partial<Record<ModuleKey, Permission>> = {
  parking: "parking:view-all",
  visitors: "visitors:manage",
  maintenance: "maintenance:manage",
  parcels: "parcels:manage",
  pets: "pets:view-all",
  logbook: "logbook:view",
};

function absentOwnerSees(actor: Actor, key: ModuleKey): boolean {
  if (communityModules.includes(key)) return true;
  // * Los indicadores del comité son los totales de la comunidad.
  if (key === "indicators") return actor.role === "committee";
  const permission = managePermissions[key];
  return permission !== undefined && can(actor, permission);
}

/**
 * Módulos que usa esta persona: los encendidos, salvo los que la caseta no ve sin su interruptor, el libro de
 * novedades, que es de la caseta, la administración y los responsables del comité (los vecinos ni lo ven), y los
 * indicadores, que la caseta no ve.
 */
export function visibleModules(
  actor: Actor & Pick<Resident, "absentOwner">,
  toggles: EnabledToggles,
): Record<ModuleKey, boolean> {
  const modules = {
    ...toggles.modules,
    logbook: toggles.modules.logbook && can(actor, "logbook:view"),
    indicators: toggles.modules.indicators && actor.role !== "concierge",
  };
  // * El super administrador ve todo.
  if (actor.absentOwner && actor.role !== "superadmin")
    return Object.fromEntries(
      Object.entries(modules).map(([key, on]) => [key, on && absentOwnerSees(actor, key as ModuleKey)]),
    ) as Record<ModuleKey, boolean>;
  if (actor.role !== "concierge") return modules;
  return Object.fromEntries(
    Object.entries(modules).map(([key, on]) => {
      const feature = conciergeOptIn[key as ModuleKey];
      return [key, on && (!feature || toggles.features[feature])];
    }),
  ) as Record<ModuleKey, boolean>;
}
