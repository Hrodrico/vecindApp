import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { site } from "@/lib/site";
import {
  getCloudUsage,
  getCommitteeEmail,
  getConcierges,
  getContractedToggles,
  getEnabledFeatures,
  getEnabledModules,
  getParcelSettings,
  getSecureLoginUsage,
  getBoothTerm,
} from "@/lib/data";
import { panelIds } from "@/lib/collapsible-panels";
import { cloudMeters, formatCloudBytes } from "@/lib/cloud-usage";
import { canManageConcierges } from "@/lib/concierges";
import { directoryAccess } from "@/lib/directory";
import { featureParents, isContractedToggle, togglePermission } from "@/lib/features";
import { retentionLabels } from "@/lib/retention";
import { secureLoginOffNotice } from "@/lib/residents";
import {
  CERTIFICATE_ADMIN_HREF,
  COMMITTEE_HREF,
  CONCIERGES_HREF,
  FREQUENT_REVIEW_HREF,
  PLAN_HREF,
} from "@/lib/navigation";
import { can, committeeCan, committeeFeatures } from "@/lib/roles";
import { boothText, roleLabel } from "@/lib/booth-terms";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { AdminSearch, type AdminSearchEntry } from "@/components/admin/AdminSearch";
import { CloudUsageMeters } from "@/components/admin/CloudUsageMeters";
import { CommitteeEmailForm } from "@/components/admin/CommitteeEmailForm";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { ParcelSettingsForm } from "@/components/parcels/ParcelPanels";
import { DismissibleNotice } from "@/components/ui/DismissibleNotice";
import { HelpTip } from "@/components/ui/HelpTip";
import { ChevronDownIcon, ChevronRightIcon, ClockIcon, FingerprintIcon } from "@/components/ui/icons";
import { ClosingDetails } from "@/components/ui/CloseOnSuccess";
import type { FeatureKey, ModuleKey } from "@/types/site";
import { setModuleEnabledAction } from "../actions";
import { setParcelSettingsAction } from "../encomiendas/actions";
import { setCommitteeEmailAction } from "./actions";
import { AUDIT_HREF } from "./auditoria/view";
import { STAFF_HREF } from "./personal/view";
import { DIRECTORY_HREF } from "./directorio/view";
import { NEIGHBORS_HREF } from "./vecinos/view";
import { PLATES_HREF } from "./patentes/view";
import { RETENTION_HREF } from "./plazos/view";
import { PRIVACY_ADMIN_HREF } from "./privacidad/view";
import { DOWNTIME_ADMIN_HREF } from "@/lib/downtime";
import { boothFeatures, boothModules } from "./toggles";
import { SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";

/** Lo que se busca de un interruptor. */
type ToggleText = { key: string; label: string; subtitle?: string; description: string; help?: string };

export const metadata: Metadata = {
  title: "Administración",
};

export default function AdminPage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Administración</h1>
        <p className="mt-1 text-muted">Gestiona vecinos y visitas, y configura la app para la comunidad.</p>
      </header>
      <Suspense fallback={<AdminSkeleton />}>
        <AdminContent />
      </Suspense>
    </Container>
  );
}

async function AdminContent() {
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
  const conciergeToggles = (["conciergeShift"] as const)
    .filter((key) => contracted.features[key] && can(resident, togglePermission(key)))
    .map((key) => ({
      key,
      ...features[key],
      enabled: enabledFeatures[key],
      // * La huella de cada conserje es una sección del conserje de turno: apagado, queda bloqueada.
      sections: (["conciergeFingerprint"] as const)
        .filter((section) => featureKeys.includes(section))
        .map((section) => ({
          key: section,
          ...features[section],
          icon: <FingerprintIcon className="h-7 w-7" />,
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
  // * Lo que muestra cada grupo cerrado, en el mismo orden que sus secciones.
  const dailySections = [
    showFrequent && "Visitas frecuentes",
    showNeighbors && "Vecinos",
    showPlates && "Patentes",
    showConcierges && t("Conserjes"),
  ].filter((label): label is string => typeof label === "string");
  const configSections = [
    managesModules && "Módulos",
    showCommittee && "Comité",
    directory && "Directorio",
    showTeam && "Equipo",
    noticeToggles.length > 0 && "Notificaciones",
    parcelSettings && site.labels.parcels,
    showCertificate && "Certificado de residencia",
    securityToggles.length > 0 && "Ingreso",
    showRetention && "Privacidad",
    showAudit && "Auditoría",
  ].filter((label): label is string => typeof label === "string");

  // * Lo que encuentra el buscador: solo lo que este perfil ve, con el menú donde está. Los textos de `keywords` son
  // * otras palabras con que se suele buscar (ej: "pin" para los conserjes).
  const daily = "Día a día";
  const settings = "Configuración";
  const appCare = "Plan y mantención";
  // * Lo que muestra el grupo de quien mantiene la app, cerrado.
  const appCareSections = [
    showDowntime && "Modo mantención",
    showPlan && "Módulos contratados",
    cloudUsage && "Almacenamiento",
  ].filter((label): label is string => typeof label === "string");
  const toggleEntries = (path: string, items: ToggleText[]): AdminSearchEntry[] =>
    items.map(({ key, label, subtitle, description, help }) => ({
      label,
      path,
      description,
      keywords: [subtitle, help].join(" "),
      href: `#modulo-${key}`,
    }));
  const entries: AdminSearchEntry[] = [
    showFrequent && {
      label: "Visitas frecuentes",
      path: daily,
      description: "Aprobar, agregar y límite por vivienda.",
      href: FREQUENT_REVIEW_HREF,
    },
    showNeighbors && {
      label: "Vecinos",
      path: daily,
      description: "Personas, viviendas y patentes.",
      keywords: "residentes arrendadas mudanza dar de baja correo celular rut perfil casa exterior propietario",
      href: NEIGHBORS_HREF,
    },
    ...toggleEntries(`${daily} › Vecinos`, neighborToggles),
    showPlates && { label: "Patentes", path: daily, description: "De cada vivienda.", href: PLATES_HREF },
    showConcierges && {
      label: t("Conserjes"),
      path: daily,
      description: t("Agregar conserjes, aprobar reemplazos y restablecer su PIN."),
      keywords: "horarios de turno largo del pin nombre del personal guardia conserje caseta",
      href: CONCIERGES_HREF,
    },
    ...toggleEntries(`${daily} › ${t("Conserjes")}`, [
      ...conciergeToggles,
      ...conciergeToggles.flatMap((item) => item.sections),
    ]),
    ...(managesModules
      ? keys.flatMap((key) => [
          ...toggleEntries(`${settings} › Módulos`, [{ key, label: site.labels[key], ...modules[key] }]),
          ...toggleEntries(
            `${settings} › Módulos › ${site.labels[key]}`,
            featureKeys
              .filter((feature) => featureParents[feature] === key)
              .map((feature) => ({ key: feature, ...features[feature] })),
          ),
        ])
      : []),
    showCommittee && {
      label: "Comité",
      path: settings,
      description: "Sus responsables y qué pueden hacer.",
      keywords: "permisos presidente",
      href: COMMITTEE_HREF,
    },
    ...(showCommittee
      ? toggleEntries(
          `${settings} › Comité`,
          committeeFeatures
            .filter((key) => isContractedToggle(contracted, key))
            .map((key) => ({ key, ...features[key] })),
        ).map((entry) => ({ ...entry, href: COMMITTEE_HREF + entry.href }))
      : []),
    directory && {
      label: "Directorio",
      path: settings,
      description: directory === "full" ? "Contactos, cuenta y documentos." : "Contactos e información útil.",
      keywords: "teléfonos enlaces cuenta bancaria información útil comunidad",
      href: DIRECTORY_HREF,
    },
    showTeam && {
      label: "Equipo",
      path: settings,
      description: t("Cuentas de conserjería y administración."),
      keywords: "personal último ingreso",
      href: STAFF_HREF,
    },
    ...toggleEntries(`${settings} › Notificaciones`, noticeToggles),
    parcelSettings && {
      label: `${site.labels.parcels} sin retirar`,
      path: settings,
      description: "Cada cuánto se recuerdan las que nadie retira.",
      keywords: "recordatorio días aviso a la administración",
      href: "#encomiendas",
    },
    showCertificate && {
      label: "Certificado de residencia",
      path: settings,
      description: "Empresa, representante legal, vigencia, firma y logo del PDF.",
      keywords: "pdf folio firma vigencia qr verificar rut empresa administradora",
      href: CERTIFICATE_ADMIN_HREF,
    },
    ...toggleEntries(`${settings} › Ingreso`, securityToggles),
    showRetention && {
      label: "Plazos de conservación",
      path: `${settings} › Privacidad`,
      description: "Cuánto se guardan los datos antes de borrarse solos.",
      keywords: Object.values(retentionLabels)
        .map(({ label }) => label)
        .join(" "),
      href: RETENTION_HREF,
    },
    showRetention && {
      label: "Aviso de privacidad",
      path: `${settings} › Privacidad`,
      description: "Responsable de los datos, quiénes lo leyeron y el cartel para la caseta.",
      keywords: "ley 21.719 datos personales derechos correo cartel qr visitas responsable",
      href: PRIVACY_ADMIN_HREF,
    },
    showAudit && {
      label: "Auditoría",
      path: settings,
      description: "Quién cambió o borró qué.",
      keywords: "historial de cambios",
      href: AUDIT_HREF,
    },
    showDowntime && {
      label: "Modo mantención",
      path: appCare,
      description: "Programar, encender o apagar la mantención de la app.",
      keywords: "mantenimiento cerrar la app aviso programado fuera de servicio",
      href: DOWNTIME_ADMIN_HREF,
    },
    showPlan && {
      label: "Módulos contratados",
      path: appCare,
      description: "Qué incluye el plan.",
      keywords: "activar pago",
      href: PLAN_HREF,
    },
    cloudUsage && {
      label: "Almacenamiento",
      path: appCare,
      description: "Espacio usado en la nube.",
      keywords: "fotos base de datos supabase",
      href: "#almacenamiento",
    },
  ].filter((entry): entry is AdminSearchEntry => Boolean(entry));

  /**
   * * Orden por uso: primero lo del día a día (lo que espera respuesta, como las visitas frecuentes por
   * * aprobar, va arriba) y al final la configuración, que se toca una vez y se olvida.
   */
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">Ingresaste como {roleLabel(resident.role, term)}.</p>
      {missingCommitteeEmail && (
        <DismissibleNotice storageKey="copia-comite-sin-correo" dismissLabel="Ocultar aviso del correo del comité">
          <p className="font-semibold text-danger">El comité no tiene correo: no se le puede dejar en copia.</p>
          <p className="mt-1">
            &quot;Copia al comité&quot; está encendida, así que las solicitudes llegan solo a la administración.{" "}
            <a href="#committee-email" className="font-semibold text-primary underline">
              Agrega el correo del comité
            </a>
            .
          </p>
        </DismissibleNotice>
      )}
      <AdminSearch entries={entries}>
        {dailySections.length > 0 && (
          <CollapsiblePanel id={panelIds.adminDaily} title="Día a día" description={dailySections.join(" · ")}>
            {showFrequent && (
              <AdminSection id="visitas-frecuentes" title="Visitas frecuentes">
                <AdminLink
                  href={FREQUENT_REVIEW_HREF}
                  title="Aprobar, agregar y límite por vivienda"
                  description={t(
                    "Las que piden las viviendas esperan tu visto bueno antes de llegar al libro de conserjería.",
                  )}
                />
              </AdminSection>
            )}
            {showNeighbors && (
              <AdminSection id="vecinos" title="Vecinos">
                <AdminLink
                  href={NEIGHBORS_HREF}
                  title="Personas, viviendas y patentes"
                  description="Agrega, edita, muda o da de baja a vecinos; ve las casas arrendadas."
                />
                {neighborToggles.length > 0 && (
                  <ModuleToggleList items={neighborToggles} toggleAction={setModuleEnabledAction} />
                )}
              </AdminSection>
            )}
            {/* * El comité no ve Vecinos: sus patentes ocupan ese mismo lugar. */}
            {showPlates && (
              <AdminSection id="patentes" title="Patentes">
                <AdminLink
                  href={PLATES_HREF}
                  title="Patentes de cada vivienda"
                  description="La administración te habilitó para agregar o quitar patentes de cualquier vivienda."
                />
              </AdminSection>
            )}
            {showConcierges && (
              <AdminSection id="conserjes" title={t("Conserjes")}>
                <AdminLink
                  href={CONCIERGES_HREF}
                  title={
                    pendingConcierges > 0
                      ? `${pendingConcierges} ${pendingConcierges === 1 ? "reemplazo por aprobar" : "reemplazos por aprobar"}`
                      : t("Conserjes de la caseta")
                  }
                  description={t(
                    "Quién usa la cuenta de conserjería: agrega conserjes, aprueba reemplazos y restablece su PIN.",
                  )}
                />
                {conciergeToggles.length > 0 && (
                  <ModuleToggleList items={conciergeToggles} toggleAction={setModuleEnabledAction} />
                )}
              </AdminSection>
            )}
          </CollapsiblePanel>
        )}
        {configSections.length > 0 && (
          <CollapsiblePanel id={panelIds.adminSettings} title="Configuración" description={configSections.join(" · ")}>
            {managesModules && (
              <AdminSection id="modulos" title="Módulos">
                <ModuleToggleList
                  items={keys.map((key) => ({
                    key,
                    label: site.labels[key],
                    ...modules[key],
                    enabled: enabled[key],
                    // * El desplegable parte abierto si tiene algo pendiente (hoy, el correo del comité).
                    open: key === featureParents.requestsCommitteeCopy && missingCommitteeEmail,
                    sections: featureKeys
                      .filter((feature) => featureParents[feature] === key)
                      .map((feature) => ({
                        key: feature,
                        ...features[feature],
                        enabled: enabledFeatures[feature],
                        parentLabel: site.labels[key],
                        locked: !enabled[key],
                        // * El correo va con su interruptor; se puede dejar listo aunque la copia esté apagada.
                        children:
                          feature === "requestsCommitteeCopy" ? (
                            <CommitteeEmailForm
                              email={committeeEmail}
                              copyEnabled={enabledFeatures.requestsCommitteeCopy}
                              action={setCommitteeEmailAction}
                            />
                          ) : undefined,
                      })),
                  }))}
                  toggleAction={setModuleEnabledAction}
                />
              </AdminSection>
            )}
            {showCommittee && (
              <AdminSection id="comite" title="Comité">
                <AdminLink
                  href={COMMITTEE_HREF}
                  title="Responsables y permisos"
                  description="Quiénes son los responsables del comité y qué pueden hacer."
                />
              </AdminSection>
            )}
            {directory && (
              <AdminSection id="directorio" title="Directorio">
                <AdminLink
                  href={DIRECTORY_HREF}
                  title={`Contactos, cuenta y documentos de ${site.labels.community}`}
                  description={
                    directory === "full"
                      ? "Edita contactos, la cuenta del condominio, documentos e información útil."
                      : "Cambia teléfonos, cargos, el orden de los contactos y el texto de la información útil."
                  }
                />
              </AdminSection>
            )}
            {showTeam && (
              <AdminSection id="equipo" title="Equipo">
                <AdminLink
                  href={STAFF_HREF}
                  title={t("Conserjería, administración y comité")}
                  description="Agrega o da de baja cuentas del equipo y ve quiénes ya ingresan a la app."
                />
              </AdminSection>
            )}
            {noticeToggles.length > 0 && (
              <AdminSection id="notificaciones" title="Notificaciones">
                <ModuleToggleList items={noticeToggles} toggleAction={setModuleEnabledAction} />
              </AdminSection>
            )}
            {parcelSettings && (
              <AdminSection
                id="encomiendas"
                title={`${site.labels.parcels} sin retirar`}
                description="Cada cuánto se recuerdan las que nadie retira."
                help="El destinatario recibe un recordatorio en la app desde el día siguiente a su llegada. Las refrigeradas, las importantes y las cartas certificadas se recuerdan todos los días. La administración recibe un solo aviso por cada una."
              >
                {/* * Se cambia de vez en cuando: cerrado muestra los valores y, al abrirlo, los campos para editarlos. */}
                <ClosingDetails className="group/parcels rounded-2xl border border-border bg-background">
                  <summary
                    aria-label={`Editar los avisos de ${site.labels.parcels.toLowerCase()} sin retirar`}
                    className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 [&::-webkit-details-marker]:hidden"
                  >
                    <span className="text-sm">
                      <span className="block">
                        <span className="font-semibold">Recordatorio al vecino: </span>
                        {parcelSettings.reminderDays === 1
                          ? "todos los días"
                          : `cada ${parcelSettings.reminderDays} días`}
                      </span>
                      <span className="block">
                        <span className="font-semibold">Aviso a la administración: </span>a los{" "}
                        {parcelSettings.adminAlertDays} {parcelSettings.adminAlertDays === 1 ? "día" : "días"}
                      </span>
                    </span>
                    <ChevronDownIcon
                      aria-hidden
                      className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open/parcels:rotate-180 motion-reduce:transition-none"
                    />
                  </summary>
                  <div className="px-4 pb-4">
                    <ParcelSettingsForm settings={parcelSettings} action={setParcelSettingsAction} />
                  </div>
                </ClosingDetails>
              </AdminSection>
            )}
            {showCertificate && (
              <AdminSection id="certificado" title="Certificado de residencia">
                <AdminLink
                  href={CERTIFICATE_ADMIN_HREF}
                  title="Datos del PDF"
                  description="Empresa, representante legal, vigencia, firma y logo. Los emitidos están en Solicitudes."
                />
              </AdminSection>
            )}
            {securityToggles.length > 0 && (
              <AdminSection
                id="ingreso"
                title="Ingreso"
                description="Opciones además del código al correo."
                help="El código al correo siempre está. Estas opciones suman rapidez o seguridad, y cada persona decide si las usa."
              >
                <ModuleToggleList items={securityToggles} toggleAction={setModuleEnabledAction} />
              </AdminSection>
            )}
            {showRetention && (
              <AdminSection id="privacidad" title="Privacidad">
                <AdminLink
                  href={PRIVACY_ADMIN_HREF}
                  title="Aviso de privacidad"
                  description="Responsable de los datos, quiénes lo leyeron y el cartel para la caseta."
                />
                <AdminLink
                  href={RETENTION_HREF}
                  title="Plazos de conservación"
                  description="Cuánto se guardan los datos antes de borrarse solos."
                />
              </AdminSection>
            )}
            {showAudit && (
              <AdminSection id="auditoria" title="Auditoría">
                <AdminLink
                  href={AUDIT_HREF}
                  title="Quién cambió o borró qué"
                  description="Cada cambio con su autor y fecha. Solo tú la ves."
                />
              </AdminSection>
            )}
          </CollapsiblePanel>
        )}
        {/**
         * * Lo de quien mantiene la app, al final y aparte: no es configuración del condominio. La mantención se usa
         * * más veces; los módulos se tocan una vez, al comienzo, y el almacenamiento solo se mira.
         */}
        {appCareSections.length > 0 && (
          <CollapsiblePanel id={panelIds.adminPlan} title={appCare} description={appCareSections.join(" · ")}>
            {showDowntime && (
              <AdminSection id="mantencion-app" title="Modo mantención">
                <AdminLink
                  href={DOWNTIME_ADMIN_HREF}
                  title="Programar, encender o apagar"
                  description="Programa una mantención con aviso previo o enciéndela ahora. Mientras dura, solo tú tienes acceso."
                />
              </AdminSection>
            )}
            {showPlan && (
              <AdminSection id="plan" title="Módulos contratados">
                <AdminLink
                  href={PLAN_HREF}
                  title="Qué incluye el plan"
                  description="Activa un módulo antes de que la administración lo vea. Solo tú lo cambias."
                />
              </AdminSection>
            )}
            {cloudUsage && (
              <AdminSection
                id="almacenamiento"
                title="Almacenamiento"
                description="Lo usado frente al plan gratis de Supabase."
                help="Lo que se llena son las fotos: a los 80 % de uso te llega un aviso. La transferencia mensual se ve en el panel de Supabase (Usage)."
              >
                <CloudUsageMeters
                  items={cloudMeters(cloudUsage).map((meter) => ({
                    label: meter.label,
                    used: formatCloudBytes(meter.usedBytes),
                    limit: formatCloudBytes(meter.limitBytes),
                    percent: meter.percent,
                    warning: meter.warning,
                    detail: meter.detail,
                  }))}
                />
              </AdminSection>
            )}
          </CollapsiblePanel>
        )}
      </AdminSearch>
    </div>
  );
}

function AdminSection({
  id,
  title,
  description,
  help,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  /** El resto de la explicación, en el signo de pregunta junto al título. */
  help?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <div className="flex items-center">
          <h3 id={id} className="text-lg font-semibold">
            {title}
          </h3>
          {help && <HelpTip about={title} text={help} />}
        </div>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Tarjeta que lleva a una página de Administración. */
function AdminLink({ href, title, description }: { href: string; title: string; description: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 transition hover:border-primary"
    >
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{description}</span>
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}

function AdminSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <SkeletonList rows={4} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
