import { cookies } from "next/headers";
import { isCurrent } from "@/lib/announcements";
import type { BoothTerm } from "@/lib/booth-terms";
import {
  getAnnouncements,
  getBusySlots,
  getExpectedParcels,
  getFrequentVisitors,
  getLostPets,
  getParcels,
  getParkingReservations,
  getPendingMaintenance,
  getPetNotices,
  getPets,
  getUnits,
  getUpcomingEvents,
  getVisitorEntries,
  getVisitorPasses,
  getWorkPermits,
} from "@/lib/data";
import { localDate } from "@/lib/datetime";
import { awaitsReview } from "@/lib/frequent-visitors";
import { maintenanceAlerts } from "@/lib/maintenance";
import { parcelInstructions } from "@/lib/parcels";
import { parkingChanges, spotStatus } from "@/lib/parking";
import { DISMISSED_LOST_PETS_COOKIE } from "@/lib/pets";
import { can } from "@/lib/roles";
import type { getSession } from "@/lib/session";
import { site } from "@/lib/site";
import { passAwaited } from "@/lib/visitor-passes";
import { DISMISSED_EVENTS_COOKIE, visibleUpcomingEvents } from "@/lib/wall";
import type { FeatureKey, ModuleKey } from "@/types/site";
import { announcementViewer } from "../avisos/view";
import { parcelViewer } from "../encomiendas/view";
import { petNoticeItem } from "../mascotas/view";
import { reservationsFromFor, stayAlerts, stayChanges } from "../visitas/view";

type HomeContext = {
  session: Awaited<ReturnType<typeof getSession>>;
  now: Date;
  modules: Record<ModuleKey, boolean>;
  features: Record<FeatureKey, boolean>;
  term: BoothTerm;
};

/** Lo que muestra el inicio, según el perfil y los módulos encendidos: solo se lee lo que se va a mostrar. */
export async function loadHome({ session, now, modules, features, term }: HomeContext) {
  const { resident, unit } = session;
  // * Del resto de las viviendas solo se sabe qué horarios están ocupados (privacidad).
  const [busy, mine, permits] = modules.parking
    ? await Promise.all([
        getBusySlots(now),
        unit ? getParkingReservations({ from: now, unitId: unit.id }) : [],
        unit ? getWorkPermits({ unitId: unit.id }) : [],
      ])
    : [[], [], []];
  // * Conserjería ve en el inicio cuántas visitas siguen dentro y cuántas tienen el plazo vencido o por vencer.
  const insideEntries =
    modules.visitors && can(resident, "visitors:manage") ? await getVisitorEntries({ open: true }) : undefined;
  const inside = insideEntries?.length;
  const today = localDate(now, site.timeZone);
  const expected =
    insideEntries && features.visitorsPass
      ? (await getVisitorPasses({ from: today, to: today })).filter((pass) => passAwaited(pass, today)).length
      : 0;
  const stayReservations = insideEntries
    ? await getParkingReservations({ from: reservationsFromFor(insideEntries, now) })
    : [];
  const alerts = insideEntries ? stayAlerts(insideEntries, stayReservations, now) : undefined;
  // * La tarjeta de estacionamientos y el aviso de plazos cambian con la hora: se vuelven a leer en ese momento.
  const changes = [
    ...parkingChanges([...busy, ...mine], now),
    ...(insideEntries ? stayChanges(insideEntries, stayReservations, now) : []),
  ];
  // * La gestión ve en el inicio las solicitudes de mantención urgentes y las vencidas (pasó su plazo).
  const maintenance =
    modules.maintenance && can(resident, "maintenance:manage")
      ? maintenanceAlerts(
          await getPendingMaintenance({ id: resident.id, unitIds: [], manager: true }),
          now,
          site.maintenance.dueHours,
        )
      : { urgent: 0, overdue: 0 };
  // * La administración ve cuántas visitas frecuentes (o patentes nuevas) esperan su visto bueno.
  const frequentToReview =
    features.visitorsFrequent && can(resident, "frequent-visitors:review")
      ? (await getFrequentVisitors({ statuses: ["pending", "approved"] })).filter(awaitsReview).length
      : 0;
  // * Encomiendas: la caseta ve cuántas hay por entregar; el vecino, solo las suyas y si tiene alguna por retirar.
  const handlesParcels = can(resident, "parcels:manage");
  const parcels = modules.parcels
    ? await getParcels({ viewer: parcelViewer(session), status: "pending", own: !handlesParcels })
    : [];
  const instructions =
    modules.parcels && handlesParcels
      ? parcelInstructions(await getExpectedParcels({}), localDate(now, site.timeZone)).length
      : 0;
  // * Avisos vigentes. La caseta, que es quien los publica, ve solo el acceso con cuántos hay.
  const announcementsViewer = announcementViewer(session, now);
  const announcements = modules.announcements
    ? (await getAnnouncements(announcementsViewer)).filter((item) => isCurrent(item, today))
    : [];
  // * Aviso del próximo evento (muro): hasta el día del evento, salvo que el vecino lo haya ocultado.
  const dismissed = ((await cookies()).get(DISMISSED_EVENTS_COOKIE)?.value ?? "").split(",");
  const events = modules.wall
    ? visibleUpcomingEvents(await getUpcomingEvents(), now, site.timeZone).filter(
        (event) => !dismissed.includes(event.id),
      )
    : [];
  // * Mascotas perdidas: cada persona cierra con la X las que no le interesan (la campana sigue llevando a la ficha).
  const hiddenLost = ((await cookies()).get(DISMISSED_LOST_PETS_COOKIE)?.value ?? "").split(",");
  const lostPets = modules.pets
    ? (await getLostPets()).filter((pet) => !hiddenLost.includes(pet.id) && pet.unitId !== unit?.id)
    : [];
  const lostUnits = lostPets.length ? await getUnits() : [];
  // * Avisos a la casa por su mascota: van primero, porque esperan una respuesta.
  const openNotices = modules.pets && session.units.length ? await getPetNotices({ open: true }) : [];
  const ownPets = openNotices.length
    ? (await Promise.all(session.units.map(({ id }) => getPets({ unitId: id })))).flat()
    : [];
  const petNotices = openNotices.flatMap((notice) => {
    const pet = ownPets.find((item) => item.id === notice.petId);
    return pet ? [petNoticeItem(notice, pet, { units: session.units, now, term, livesThere: true })] : [];
  });
  const freeNow = site.parking.spots.filter((spot) => spotStatus(spot.id, busy, now).state === "free").length;

  return {
    resident,
    unit,
    now,
    modules,
    term,
    busy,
    mine,
    permits,
    inside,
    expected,
    alerts,
    changes,
    maintenance,
    frequentToReview,
    handlesParcels,
    parcels,
    instructions,
    announcementsViewer,
    announcements,
    events,
    lostPets,
    lostUnits,
    petNotices,
    freeNow,
  };
}

export type HomeData = Awaited<ReturnType<typeof loadHome>>;
