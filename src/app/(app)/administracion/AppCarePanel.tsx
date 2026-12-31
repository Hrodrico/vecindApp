import { cloudMeters, formatCloudBytes } from "@/lib/cloud-usage";
import { DOWNTIME_ADMIN_HREF } from "@/lib/downtime";
import { PLAN_HREF } from "@/lib/navigation";
import { CloudUsageMeters } from "@/components/admin/CloudUsageMeters";
import { panelIds } from "@/lib/collapsible-panels";
import { AdminLink, AdminSection } from "@/components/admin/AdminSection";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { adminGroups, type AdminAccess } from "./access";

/** Lo de quien mantiene la app: no es configuración del condominio, por eso va aparte y al final. */
export function AppCarePanel({ access }: { access: AdminAccess }) {
  const { cloudUsage, showPlan, showDowntime } = access;
  const appCareSections = [
    showDowntime && "Modo mantención",
    showPlan && "Módulos contratados",
    cloudUsage && "Almacenamiento",
  ].filter((label): label is string => typeof label === "string");

  if (appCareSections.length === 0) return null;
  return (
    <CollapsiblePanel id={panelIds.adminPlan} title={adminGroups.appCare} description={appCareSections.join(" · ")}>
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
  );
}
