import { notFound } from "next/navigation";
import { site } from "@/lib/site";
import {
  getBoothTerm,
  getCloudUsage,
  getCommitteeEmail,
  getConcierges,
  getContractedToggles,
  getEnabledFeatures,
  getEnabledModules,
  getParcelSettings,
  getSecureLoginUsage,
} from "@/lib/data";
import { boothText } from "@/lib/booth-terms";
import { CONCIERGE_SHIFTS_PERMISSION } from "@/lib/concierge-shifts";
import { canManageConcierges } from "@/lib/concierges";
import { directoryAccess } from "@/lib/directory";
import { togglePermission } from "@/lib/features";
import { secureLoginOffNotice } from "@/lib/residents";
import { can, committeeCan, committeeFeatures } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { BadgeIcon, ClockIcon, FingerprintIcon } from "@/components/ui/icons";
import type { FeatureKey, ModuleKey } from "@/types/site";
import { boothFeatures, boothModules } from "./toggles";

/** Los grupos de Administración, como los nombran sus paneles y el buscador. */
export const adminGroups = { daily: "Día a día", settings: "Configuración", appCare: "Plan y mantención" } as const;

/**
 * Lo que ve y puede cambiar este perfil en Administración: qué secciones se muestran, sus interruptores y lo que
 * tienen pendiente. De aquí salen los paneles y el buscador, para que nunca muestren cosas distintas.
 */
export async function loadAdminAccess() {
  const [{ resident }, contracted, enabled, enabledFeatures, committeeEmail, term] = await Promise.all([
    getSession(),
    getContractedToggles(),
    getEnabledModules(),
    getEnabledFeatures(),
    getCommitteeEmail(),
    getBoothTerm(),
  ]);
  // * Los textos dicen conserje o guardia, según cómo llame el condominio al personal de la caseta.
  const t = (text: string) => boothText(text, term);
  const features = boothFeatures(term);
  const modules = boothModules(term);
  if (!can(resident, "admin:open")) notFound();
  const managesModules = can(resident, "modules:manage");
  const cloudUsage = can(resident, "cloud:view") ? await getCloudUsage() : null;

  // * Solo los módulos contratados: los demás los activa quien mantiene la app, en la config.
  const keys = (Object.keys(contracted.modules) as ModuleKey[]).filter((key) => contracted.modules[key]);
  // * Lo que este perfil puede encender. Los permisos del comité van en su propia página.
  const featureKeys = (Object.keys(contracted.features) as FeatureKey[]).filter(
    (key) =>
      contracted.features[key] &&
      can(resident, togglePermission(key)) &&
      !(committeeFeatures as readonly FeatureKey[]).includes(key),
  );
  const directory = contracted.modules.community ? directoryAccess(resident) : null;
  // * Interruptores sin módulo: van junto a Vecinos, solo para quien puede encenderlos (la administración).
  const neighborToggles = (["contactChangeConcierge"] as const)
    .filter((key) => contracted.features[key] && can(resident, togglePermission(key)))
    .map((key) => ({ key, ...features[key], enabled: enabledFeatures[key] }));
  // * Avisos por correo y citófono: la administración y el super administrador. Al celular: solo el super administrador.
  const noticeToggles = (["emailNotices", "pushNotices", "intercom"] as const)
    .filter((key) => contracted.features[key] && can(resident, togglePermission(key)))
    .map((key) => ({ key, ...features[key], enabled: enabledFeatures[key] }));
  // * Recordatorios de las encomiendas que nadie retira, con su módulo encendido.
  const parcelSettings = can(resident, "parcels:settings") && enabled.parcels ? await getParcelSettings() : null;
  // * Ingreso seguro: solo el super administrador.
  const securityKeys = (["loginPasskey", "loginTotp"] as const).filter(
    (key) => contracted.features[key] && can(resident, togglePermission(key)),
  );
  // * Antes de apagarla, cuántas personas la usan: dejan de pedírsela hasta que se vuelva a encender.
  const usage = securityKeys.length > 0 ? await getSecureLoginUsage() : null;
  const securityToggles = securityKeys.map((key) => ({
    key,
    ...features[key],
    icon: key === "loginPasskey" ? <FingerprintIcon className="h-7 w-7" /> : <ClockIcon className="h-6 w-6" />,
    enabled: enabledFeatures[key],
    confirmOff: usage ? secureLoginOffNotice(key, usage) : undefined,
  }));
  /**
   * * Conserje de turno: lo gestionan la administración y el super administrador (el comité, si lo habilitan).
   * * Los interruptores los ve solo quien puede encenderlos.
   */
  const showConcierges = contracted.features.conciergeShift && canManageConcierges(resident);
  const showShifts = contracted.features.conciergeShift && can(resident, CONCIERGE_SHIFTS_PERMISSION);
  const conciergeToggles = (["conciergeShift"] as const)
    .filter((key) => contracted.features[key] && can(resident, togglePermission(key)))
    .map((key) => ({
      key,
      ...features[key],
      enabled: enabledFeatures[key],
      // * La huella y lo que ven los vecinos son secciones del conserje de turno: apagado, queda bloqueada.
      sections: (["conciergeFingerprint", "conciergeOnDuty"] as const)
        .filter((section) => featureKeys.includes(section))
        .map((section) => ({
          key: section,
          ...features[section],
          icon:
            section === "conciergeFingerprint" ? (
              <FingerprintIcon className="h-7 w-7" />
            ) : (
              <BadgeIcon className="h-6 w-6" />
            ),
          enabled: enabledFeatures[section],
          parentLabel: features[key].label,
          locked: !enabledFeatures[key],
        })),
    }));
  const pendingConcierges = showConcierges
    ? (await getConcierges()).filter((concierge) => concierge.status === "pending").length
    : 0;
  // * "Copia al comité" encendida sin correo: las solicitudes llegan solo a la administración.
  const missingCommitteeEmail = managesModules && enabledFeatures.requestsCommitteeCopy && !committeeEmail;

  const showFrequent = can(resident, "frequent-visitors:review") && enabledFeatures.visitorsFrequent;
  const showNeighbors = can(resident, "residents:manage");
  const showPlates = committeeCan(resident, "committeeVehicles");
  const showTeam = can(resident, "staff:manage");
  const showCommittee = can(resident, "committee:manage");
  const showPlan = can(resident, "plan:manage");
  const showRetention = can(resident, "retention:manage");
  const showAudit = can(resident, "audit:view");
  const showDowntime = can(resident, "downtime:manage");
  // * Se prepara antes de encender la sección: aparece mientras esté contratada.
  const showCertificate =
    can(resident, "certificates:manage") && site.modules.maintenance && site.features.residenceCertificatePdf;

  return {
    resident,
    contracted,
    enabled,
    enabledFeatures,
    committeeEmail,
    term,
    t,
    features,
    modules,
    managesModules,
    cloudUsage,
    keys,
    featureKeys,
    directory,
    neighborToggles,
    noticeToggles,
    parcelSettings,
    securityToggles,
    showConcierges,
    showShifts,
    conciergeToggles,
    pendingConcierges,
    missingCommitteeEmail,
    showFrequent,
    showNeighbors,
    showPlates,
    showTeam,
    showCommittee,
    showPlan,
    showRetention,
    showAudit,
    showDowntime,
    showCertificate,
  };
}

export type AdminAccess = Awaited<ReturnType<typeof loadAdminAccess>>;
