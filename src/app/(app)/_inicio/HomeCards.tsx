import { boothText } from "@/lib/booth-terms";
import { FREQUENT_REVIEW_HREF, moduleHrefs, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { reservedLaterToday } from "@/lib/parking";
import { can } from "@/lib/roles";
import { site } from "@/lib/site";
import { AccessCard } from "@/components/layout/AccessCard";
import { BadgeIcon, MegaphoneIcon, PackageIcon, ParkingIcon, PawIcon, WrenchIcon } from "@/components/ui/icons";
import { pendingSummary } from "../encomiendas/view";
import { PET_REPORT_HREF } from "../mascotas/view";
import { MAINTENANCE_HREF, MAINTENANCE_TITLE, maintenanceAlertLabel } from "../solicitudes/mantencion/view";
import type { HomeData } from "./load";

/** Los accesos del inicio, en el orden en que los usa cada perfil. Para la caseta, Visitas va primero y destacada. */
export function HomeCards({ home, booth }: { home: HomeData; booth: boolean }) {
  const {
    resident,
    unit,
    now,
    modules,
    term,
    busy,
    inside,
    expected,
    maintenance,
    frequentToReview,
    handlesParcels,
    parcels,
    instructions,
    announcements,
    freeNow,
  } = home;
  const parkingCard = modules.parking && (
    <AccessCard
      key="parking"
      href={!unit && can(resident, "parking:view-all") ? PARKING_OCCUPANCY_HREF : moduleHrefs.parking}
      icon={<ParkingIcon />}
      title={site.labels.parking}
      detail={`${freeNow} de ${site.parking.spots.length} libres ahora${unit ? " · Reservar" : " · Ver ocupación"}`}
      extra={reservedLaterToday(busy, now, site.timeZone)}
      tone={booth ? "default" : "primary"}
    />
  );
  const visitorsCard = inside !== undefined && (
    <AccessCard
      key="visitors"
      href={moduleHrefs.visitors}
      icon={<BadgeIcon />}
      title={site.labels.visitors}
      detail={`${inside === 1 ? "1 visita dentro" : `${inside} visitas dentro`} · Registrar ingreso o salida`}
      extra={expected > 0 ? `${expected === 1 ? "1 autorizada" : `${expected} autorizadas`} por llegar hoy` : undefined}
      tone={booth ? "primary" : "default"}
    />
  );

  const parcelsCard = modules.parcels && (handlesParcels || parcels.length > 0) && (
    <AccessCard
      key="parcels"
      href={moduleHrefs.parcels}
      icon={<PackageIcon />}
      title={site.labels.parcels}
      detail={
        handlesParcels
          ? pendingSummary(parcels, now, instructions)
          : parcels.length === 1
            ? "Tienes 1 por retirar"
            : `Tienes ${parcels.length} por retirar`
      }
      tone={handlesParcels ? "default" : "notice"}
    />
  );

  // * Quien ve una mascota suelta no siempre sabe que se avisa en Mascotas.
  const petReportCard = modules.pets && unit && (
    <AccessCard
      key="pet-report"
      href={PET_REPORT_HREF}
      icon={<PawIcon />}
      title="Vi una mascota suelta"
      detail={boothText("Avísale a la conserjería, sin tu nombre", term)}
      tone="default"
    />
  );

  const announcementsCard = booth && modules.announcements && (
    <AccessCard
      key="announcements"
      href={moduleHrefs.announcements}
      icon={<MegaphoneIcon />}
      title={site.labels.announcements}
      detail={`${announcements.length === 1 ? "1 vigente" : `${announcements.length} vigentes`} · Publicar un aviso`}
      tone="default"
    />
  );

  /**
   * * En computador, dos columnas: a lo ancho cada tarjeta medía ~1000 px y el chevron quedaba lejos. La que
   * * queda sola en su fila (la última, si son impares; ej: el vecino solo ve Estacionamientos) usa ambas.
   */
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {booth
        ? [visitorsCard, parcelsCard, announcementsCard, parkingCard]
        : [parkingCard, visitorsCard, parcelsCard, petReportCard]}

      {(maintenance.urgent > 0 || maintenance.overdue > 0) && (
        <AccessCard
          href={MAINTENANCE_HREF}
          icon={<WrenchIcon />}
          title={MAINTENANCE_TITLE}
          detail={maintenanceAlertLabel(maintenance)}
          tone="danger"
        />
      )}

      {frequentToReview > 0 && (
        <AccessCard
          href={FREQUENT_REVIEW_HREF}
          icon={<BadgeIcon />}
          title="Visitas frecuentes"
          detail={frequentToReview === 1 ? "1 solicitud por aprobar" : `${frequentToReview} solicitudes por aprobar`}
          tone="notice"
        />
      )}
    </div>
  );
}
