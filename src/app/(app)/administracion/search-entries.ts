import { site } from "@/lib/site";
import { DOWNTIME_ADMIN_HREF } from "@/lib/downtime";
import { featureParents, isContractedToggle } from "@/lib/features";
import {
  CERTIFICATE_ADMIN_HREF,
  COMMITTEE_HREF,
  CONCIERGES_HREF,
  CONCIERGE_SHIFTS_HREF,
  FREQUENT_REVIEW_HREF,
  PLAN_HREF,
} from "@/lib/navigation";
import { retentionLabels } from "@/lib/retention";
import { committeeFeatures } from "@/lib/roles";
import type { AdminSearchEntry } from "@/components/admin/AdminSearch";
import { adminGroups, type AdminAccess } from "./access";
import { AUDIT_HREF } from "./auditoria/view";
import { DIRECTORY_HREF } from "./directorio/view";
import { PLATES_HREF } from "./patentes/view";
import { STAFF_HREF } from "./personal/view";
import { RETENTION_HREF } from "./plazos/view";
import { PRIVACY_ADMIN_HREF } from "./privacidad/view";
import { NEIGHBORS_HREF } from "./vecinos/view";

/** Lo que se busca de un interruptor. */
type ToggleText = { key: string; label: string; subtitle?: string; description: string; help?: string };

const toggleEntries = (path: string, items: ToggleText[]): AdminSearchEntry[] =>
  items.map(({ key, label, subtitle, description, help }) => ({
    label,
    path,
    description,
    keywords: [subtitle, help].join(" "),
    href: `#modulo-${key}`,
  }));

/**
 * * Lo que encuentra el buscador: solo lo que este perfil ve, con el menú donde está. Los textos de `keywords` son
 * * otras palabras con que se suele buscar (ej: "pin" para los conserjes).
 */
export function adminSearchEntries(access: AdminAccess): AdminSearchEntry[] {
  const {
    contracted,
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
  } = access;
  return [
    showFrequent && {
      label: "Visitas frecuentes",
      path: adminGroups.daily,
      description: "Aprobar, agregar y límite por vivienda.",
      href: FREQUENT_REVIEW_HREF,
    },
    showNeighbors && {
      label: "Vecinos",
      path: adminGroups.daily,
      description: "Personas, viviendas y patentes.",
      keywords: "residentes arrendadas mudanza dar de baja correo celular rut perfil casa exterior propietario",
      href: NEIGHBORS_HREF,
    },
    ...toggleEntries(`${adminGroups.daily} › Vecinos`, neighborToggles),
    showPlates && { label: "Patentes", path: adminGroups.daily, description: "De cada vivienda.", href: PLATES_HREF },
    showConcierges && {
      label: t("Conserjes"),
      path: adminGroups.daily,
      description: t("Agregar conserjes, aprobar reemplazos y restablecer su PIN."),
      keywords: "horarios de turno largo del pin nombre del personal guardia conserje caseta",
      href: CONCIERGES_HREF,
    },
    showShifts && {
      label: "Turnos de la caseta",
      path: adminGroups.daily,
      description: t("Cómo se repartieron y quién cubrió cada uno, mes a mes."),
      keywords: "historial horas trabajadas conserje guardia reemplazo noche",
      href: CONCIERGE_SHIFTS_HREF,
    },
    ...toggleEntries(`${adminGroups.daily} › ${t("Conserjes")}`, [
      ...conciergeToggles,
      ...conciergeToggles.flatMap((item) => item.sections),
    ]),
    ...(managesModules
      ? keys.flatMap((key) => [
          ...toggleEntries(`${adminGroups.settings} › Módulos`, [{ key, label: site.labels[key], ...modules[key] }]),
          ...toggleEntries(
            `${adminGroups.settings} › Módulos › ${site.labels[key]}`,
            featureKeys
              .filter((feature) => featureParents[feature] === key)
              .map((feature) => ({ key: feature, ...features[feature] })),
          ),
        ])
      : []),
    showCommittee && {
      label: "Comité",
      path: adminGroups.settings,
      description: "Sus responsables y qué pueden hacer.",
      keywords: "permisos presidente",
      href: COMMITTEE_HREF,
    },
    ...(showCommittee
      ? toggleEntries(
          `${adminGroups.settings} › Comité`,
          committeeFeatures
            .filter((key) => isContractedToggle(contracted, key))
            .map((key) => ({ key, ...features[key] })),
        ).map((entry) => ({ ...entry, href: COMMITTEE_HREF + entry.href }))
      : []),
    directory && {
      label: "Directorio",
      path: adminGroups.settings,
      description: directory === "full" ? "Contactos, cuenta y documentos." : "Contactos e información útil.",
      keywords: "teléfonos enlaces cuenta bancaria información útil comunidad",
      href: DIRECTORY_HREF,
    },
    showTeam && {
      label: "Equipo",
      path: adminGroups.settings,
      description: t("Cuentas de conserjería y administración."),
      keywords: "personal último ingreso",
      href: STAFF_HREF,
    },
    ...toggleEntries(`${adminGroups.settings} › Notificaciones`, noticeToggles),
    parcelSettings && {
      label: `${site.labels.parcels} sin retirar`,
      path: adminGroups.settings,
      description: "Cada cuánto se recuerdan las que nadie retira.",
      keywords: "recordatorio días aviso a la administración",
      href: "#encomiendas",
    },
    showCertificate && {
      label: "Certificado de residencia",
      path: adminGroups.settings,
      description: "Empresa, representante legal, vigencia, firma y logo del PDF.",
      keywords: "pdf folio firma vigencia qr verificar rut empresa administradora",
      href: CERTIFICATE_ADMIN_HREF,
    },
    ...toggleEntries(`${adminGroups.settings} › Ingreso`, securityToggles),
    showRetention && {
      label: "Plazos de conservación",
      path: `${adminGroups.settings} › Privacidad`,
      description: "Cuánto se guardan los datos antes de borrarse solos.",
      keywords: Object.values(retentionLabels)
        .map(({ label }) => label)
        .join(" "),
      href: RETENTION_HREF,
    },
    showRetention && {
      label: "Aviso de privacidad",
      path: `${adminGroups.settings} › Privacidad`,
      description: "Responsable de los datos, quiénes lo leyeron y el cartel para la caseta.",
      keywords: "ley 21.719 datos personales derechos correo cartel qr visitas responsable",
      href: PRIVACY_ADMIN_HREF,
    },
    showAudit && {
      label: "Auditoría",
      path: adminGroups.settings,
      description: "Quién cambió o borró qué.",
      keywords: "historial de cambios",
      href: AUDIT_HREF,
    },
    showDowntime && {
      label: "Modo mantención",
      path: adminGroups.appCare,
      description: "Programar, encender o apagar la mantención de la app.",
      keywords: "mantenimiento cerrar la app aviso programado fuera de servicio",
      href: DOWNTIME_ADMIN_HREF,
    },
    showPlan && {
      label: "Módulos contratados",
      path: adminGroups.appCare,
      description: "Qué incluye el plan.",
      keywords: "activar pago",
      href: PLAN_HREF,
    },
    cloudUsage && {
      label: "Almacenamiento",
      path: adminGroups.appCare,
      description: "Espacio usado en la nube.",
      keywords: "fotos base de datos supabase",
      href: "#almacenamiento",
    },
  ].filter((entry): entry is AdminSearchEntry => Boolean(entry));
}
