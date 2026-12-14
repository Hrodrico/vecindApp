import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { site } from "@/lib/site";
import {
  getCloudUsage,
  getCommitteeEmail,
  getConcierges,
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
import { featureParents, togglePermission } from "@/lib/features";
import { secureLoginOffNotice } from "@/lib/residents";
import { CONCIERGES_HREF, FREQUENT_REVIEW_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { boothText, roleLabel } from "@/lib/booth-terms";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { CloudUsageMeters } from "@/components/admin/CloudUsageMeters";
import { CommitteeEmailForm } from "@/components/admin/CommitteeEmailForm";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { ParcelSettingsForm } from "@/components/parcels/ParcelPanels";
import { DismissibleNotice } from "@/components/ui/DismissibleNotice";
import { HelpTip } from "@/components/ui/HelpTip";
import { ChevronRightIcon, ClockIcon, FingerprintIcon } from "@/components/ui/icons";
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
import { boothFeatures, boothModules } from "./toggles";
import { SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";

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
  const [{ resident }, enabled, enabledFeatures, committeeEmail, term] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
    getCommitteeEmail(),
    getBoothTerm(),
  ]);
  // * Los textos dicen conserje o guardia, según cómo llame el condominio al personal de la caseta.
  const t = (text: string) => boothText(text, term);
  const features = boothFeatures(term);
  const modules = boothModules(term);
  if (!can(resident.role, "modules:manage")) notFound();
  const cloudUsage = can(resident.role, "cloud:view") ? await getCloudUsage() : null;

  // * Solo los módulos contratados: los demás los activa quien mantiene la app, en la config.
  const keys = (Object.keys(site.modules) as ModuleKey[]).filter((key) => site.modules[key]);
  // * Lo que este perfil puede encender (ej: "El comité edita el directorio" solo la administración).
  const featureKeys = (Object.keys(site.features) as FeatureKey[]).filter(
    (key) => site.features[key] && can(resident.role, togglePermission(key)),
  );
  const directory = site.modules.community ? directoryAccess(resident.role, enabledFeatures) : null;
  // * Interruptores sin módulo: van junto a Vecinos, solo para quien puede encenderlos (la administración).
  const neighborToggles = (["committeeVehicles", "contactChangeConcierge"] as const)
    .filter((key) => site.features[key] && can(resident.role, togglePermission(key)))
    .map((key) => ({ key, ...features[key], enabled: enabledFeatures[key] }));
  // * Avisos por correo y citófono: la administración y el super administrador. Al celular: solo el super administrador.
  const noticeToggles = (["emailNotices", "pushNotices", "intercom"] as const)
    .filter((key) => site.features[key] && can(resident.role, togglePermission(key)))
    .map((key) => ({ key, ...features[key], enabled: enabledFeatures[key] }));
  // * Recordatorios de las encomiendas que nadie retira, con su módulo encendido.
  const parcelSettings = can(resident.role, "parcels:settings") && enabled.parcels ? await getParcelSettings() : null;
  // * Ingreso seguro: solo el super administrador.
  const securityKeys = (["loginPasskey", "loginTotp"] as const).filter(
    (key) => site.features[key] && can(resident.role, togglePermission(key)),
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
  const showConcierges = site.features.conciergeShift && canManageConcierges(resident.role, enabledFeatures);
  const conciergeToggles = (["conciergeShift", "conciergeCommitteeManage"] as const)
    .filter((key) => site.features[key] && can(resident.role, togglePermission(key)))
    .map((key) => ({ key, ...features[key], enabled: enabledFeatures[key] }));
  const pendingConcierges = showConcierges
    ? (await getConcierges()).filter((concierge) => concierge.status === "pending").length
    : 0;
  // * "Copia al comité" encendida sin correo: las solicitudes llegan solo a la administración.
  const missingCommitteeEmail = enabledFeatures.requestsCommitteeCopy && !committeeEmail;

  const showFrequent = can(resident.role, "frequent-visitors:review") && enabledFeatures.visitorsFrequent;
  const showNeighbors = can(resident.role, "residents:manage");
  const showPlates = resident.role === "committee" && enabledFeatures.committeeVehicles;
  const showTeam = can(resident.role, "staff:manage");
  const showRetention = can(resident.role, "retention:manage");
  const showAudit = can(resident.role, "audit:view");
  // * Lo que muestra cada grupo cerrado, en el mismo orden que sus secciones.
  const dailySections = [
    showFrequent && "Visitas frecuentes",
    showNeighbors && "Vecinos",
    showPlates && "Patentes",
    showConcierges && t("Conserjes"),
    directory && "Directorio",
    showTeam && "Equipo",
  ].filter((label): label is string => typeof label === "string");
  const configSections = [
    "Módulos",
    noticeToggles.length > 0 && "Avisos",
    parcelSettings && site.labels.parcels,
    securityToggles.length > 0 && "Ingreso",
    showRetention && "Privacidad",
    showAudit && "Auditoría",
  ].filter((label): label is string => typeof label === "string");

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
        </CollapsiblePanel>
      )}
      <CollapsiblePanel id={panelIds.adminSettings} title="Configuración" description={configSections.join(" · ")}>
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
        {noticeToggles.length > 0 && (
          <AdminSection id="avisos" title="Avisos">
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
            <div className="rounded-2xl border border-border bg-background p-4">
              <ParcelSettingsForm settings={parcelSettings} action={setParcelSettingsAction} />
            </div>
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
      {/* * Lo de quien mantiene la app, al final y aparte: no es configuración del condominio. */}
      {cloudUsage && (
        <CollapsiblePanel id={panelIds.adminPlan} title="Plan y almacenamiento" description="Almacenamiento">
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
        </CollapsiblePanel>
      )}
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
