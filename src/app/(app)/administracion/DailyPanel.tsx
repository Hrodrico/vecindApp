import { panelIds } from "@/lib/collapsible-panels";
import { CONCIERGES_HREF, FREQUENT_REVIEW_HREF } from "@/lib/navigation";
import { AdminLink, AdminSection } from "@/components/admin/AdminSection";
import { ModuleToggleList } from "@/components/admin/ModuleToggleList";
import { CollapsiblePanel } from "@/components/ui/CollapsiblePanel";
import { setModuleEnabledAction } from "../actions";
import { adminGroups, type AdminAccess } from "./access";
import { PLATES_HREF } from "./patentes/view";
import { NEIGHBORS_HREF } from "./vecinos/view";

/** Lo que espera respuesta o se usa seguido: visitas frecuentes, vecinos, patentes y conserjes. */
export function DailyPanel({ access }: { access: AdminAccess }) {
  const {
    t,
    neighborToggles,
    showConcierges,
    conciergeToggles,
    pendingConcierges,
    showFrequent,
    showNeighbors,
    showPlates,
  } = access;
  const dailySections = [
    showFrequent && "Visitas frecuentes",
    showNeighbors && "Vecinos",
    showPlates && "Patentes",
    showConcierges && t("Conserjes"),
  ].filter((label): label is string => typeof label === "string");

  if (dailySections.length === 0) return null;
  return (
    <CollapsiblePanel id={panelIds.adminDaily} title={adminGroups.daily} description={dailySections.join(" · ")}>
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
  );
}
