import { site } from "@/lib/site";
import { panelIds } from "@/lib/collapsible-panels";
import { featureParents } from "@/lib/features";
import { CERTIFICATE_ADMIN_HREF, COMMITTEE_HREF } from "@/lib/navigation";
import { AdminLink, AdminSection } from "@/components/admin/AdminSection";
import { CommitteeEmailForm } from "@/components/admin/CommitteeEmailForm";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { ParcelSettingsForm } from "@/components/parcels/ParcelPanels";
import { ClosingDetails } from "@/components/ui/CloseOnSuccess";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { ChevronDownIcon } from "@/components/ui/icons";
import { setModuleEnabledAction } from "../actions";
import { setParcelSettingsAction } from "../encomiendas/actions";
import { adminGroups, type AdminAccess } from "./access";
import { setCommitteeEmailAction } from "./actions";
import { AUDIT_HREF } from "./auditoria/view";
import { DIRECTORY_HREF } from "./directorio/view";
import { STAFF_HREF } from "./personal/view";
import { RETENTION_HREF } from "./plazos/view";
import { PRIVACY_ADMIN_HREF } from "./privacidad/view";

/** Lo que se configura una vez y casi no se toca: módulos, permisos, equipo, avisos, ingreso y privacidad. */
export function SettingsPanel({ access }: { access: AdminAccess }) {
  const {
    enabled,
    enabledFeatures,
    committeeEmail,
    t,
    features,
    modules,
    managesModules,
    keys,
    featureKeys,
    directory,
    noticeToggles,
    parcelSettings,
    securityToggles,
    missingCommitteeEmail,
    showTeam,
    showCommittee,
    showRetention,
    showAudit,
    showCertificate,
  } = access;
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

  if (configSections.length === 0) return null;
  return (
    <CollapsiblePanel id={panelIds.adminSettings} title={adminGroups.settings} description={configSections.join(" · ")}>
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
          <ParcelReminders settings={parcelSettings} />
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
  );
}

/** Se cambia de vez en cuando: cerrado muestra los valores y, al abrirlo, los campos para editarlos. */
function ParcelReminders({ settings }: { settings: NonNullable<AdminAccess["parcelSettings"]> }) {
  return (
    <ClosingDetails className="group/parcels rounded-2xl border border-border bg-background">
      <summary
        aria-label={`Editar los avisos de ${site.labels.parcels.toLowerCase()} sin retirar`}
        className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 [&::-webkit-details-marker]:hidden"
      >
        <span className="text-sm">
          <span className="block">
            <span className="font-semibold">Recordatorio al vecino: </span>
            {settings.reminderDays === 1 ? "todos los días" : `cada ${settings.reminderDays} días`}
          </span>
          <span className="block">
            <span className="font-semibold">Aviso a la administración: </span>a los {settings.adminAlertDays}{" "}
            {settings.adminAlertDays === 1 ? "día" : "días"}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open/parcels:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="px-4 pb-4">
        <ParcelSettingsForm settings={settings} action={setParcelSettingsAction} />
      </div>
    </ClosingDetails>
  );
}
