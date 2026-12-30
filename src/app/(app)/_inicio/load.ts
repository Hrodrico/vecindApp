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

/** Los horarios ocupados y lo de la propia vivienda: de las demás solo se sabe qué está ocupado (privacidad). */
async function loadParking({ session: { unit }, now, modules }: HomeContext) {
  const [busy, mine, permits] = modules.parking
    ? await Promise.all([
        getBusySlots(now),
        unit ? getParkingReservations({ from: now, unitId: unit.id }) : [],
        unit ? getWorkPermits({ unitId: unit.id }) : [],
      ])
    : [[], [], []];
  const freeNow = site.parking.spots.filter((spot) => spotStatus(spot.id, busy, now).state === "free").length;
  return { busy, mine, permits, freeNow };
}

/** Conserjería ve cuántas visitas siguen dentro, cuántas se esperan y cuáles tienen el plazo vencido o por vencer. */
async function loadVisits({ session: { resident }, now, modules, features }: HomeContext) {
  if (!modules.visitors || !can(resident, "visitors:manage"))
    return { inside: undefined, expected: 0, alerts: undefined, changes: [] };
  const today = localDate(now, site.timeZone);
  const [[entries, reservations], passes] = await Promise.all([
    // * Desde cuándo leer las reservas depende de las visitas que siguen dentro: van una tras otra.
    getVisitorEntries({ open: true }).then(
      async (open) => [open, await getParkingReservations({ from: reservationsFromFor(open, now) })] as const,
    ),
    features.visitorsPass ? getVisitorPasses({ from: today, to: today }) : [],
  ]);
  return {
    inside: entries.length,
    expected: passes.filter((pass) => passAwaited(pass, today)).length,
    alerts: stayAlerts(entries, reservations, now),
    changes: stayChanges(entries, reservations, now),
  };
}

/** Lo que espera a la gestión: solicitudes urgentes o vencidas (pasó su plazo) y visitas frecuentes por aprobar. */
async function loadReviews({ session: { resident }, now, modules, features }: HomeContext) {
  const [pending, frequent] = await Promise.all([
    modules.maintenance && can(resident, "maintenance:manage")
      ? getPendingMaintenance({ id: resident.id, unitIds: [], manager: true })
      : undefined,
    // * También las aprobadas: pueden traer patentes nuevas que esperan el visto bueno.
    features.visitorsFrequent && can(resident, "frequent-visitors:review")
      ? getFrequentVisitors({ statuses: ["pending", "approved"] })
      : [],
  ]);
  return {
    maintenance: pending ? maintenanceAlerts(pending, now, site.maintenance.dueHours) : { urgent: 0, overdue: 0 },
    frequentToReview: frequent.filter(awaitsReview).length,
  };
}

/** Encomiendas: la caseta ve cuántas hay por entregar; el vecino, solo las suyas y si tiene alguna por retirar. */
async function loadParcels({ session, now, modules }: HomeContext) {
  const handlesParcels = can(session.resident, "parcels:manage");
  const [parcels, expected] = await Promise.all([
    modules.parcels ? getParcels({ viewer: parcelViewer(session), status: "pending", own: !handlesParcels }) : [],
    modules.parcels && handlesParcels ? getExpectedParcels({}) : [],
  ]);
  const instructions = parcelInstructions(expected, localDate(now, site.timeZone)).length;
  return { handlesParcels, parcels, instructions };
}

/** Avisos vigentes. La caseta, que es quien los publica, ve solo el acceso con cuántos hay. */
async function loadAnnouncements({ session, now, modules }: HomeContext) {
  const announcementsViewer = announcementViewer(session, now);
  const today = localDate(now, site.timeZone);
  const announcements = modules.announcements
    ? (await getAnnouncements(announcementsViewer)).filter((item) => isCurrent(item, today))
    : [];
  return { announcementsViewer, announcements };
}

/** Lo que la persona ocultó con la X, guardado en una cookie de su navegador. */
async function hiddenIds(cookie: string) {
  return ((await cookies()).get(cookie)?.value ?? "").split(",");
}

/** Aviso del próximo evento (muro): hasta el día del evento, salvo que el vecino lo haya ocultado. */
async function loadEvents({ now, modules }: HomeContext) {
  if (!modules.wall) return [];
  const [events, dismissed] = await Promise.all([getUpcomingEvents(), hiddenIds(DISMISSED_EVENTS_COOKIE)]);
  return visibleUpcomingEvents(events, now, site.timeZone).filter((event) => !dismissed.includes(event.id));
}

/** Mascotas perdidas: cada persona cierra con la X las que no le interesan (la campana sigue llevando a la ficha). */
async function loadLostPets({ session: { unit }, modules }: HomeContext) {
  if (!modules.pets) return { lostPets: [], lostUnits: [] };
  const [lost, hidden] = await Promise.all([getLostPets(), hiddenIds(DISMISSED_LOST_PETS_COOKIE)]);
  const lostPets = lost.filter((pet) => !hidden.includes(pet.id) && pet.unitId !== unit?.id);
  return { lostPets, lostUnits: lostPets.length ? await getUnits() : [] };
}

/** Avisos a la casa por su mascota: van primero, porque esperan una respuesta. */
async function loadPetNotices({ session: { units }, now, modules, term }: HomeContext) {
  const notices = modules.pets && units.length ? await getPetNotices({ open: true }) : [];
  if (!notices.length) return [];
  const pets = (await Promise.all(units.map(({ id }) => getPets({ unitId: id })))).flat();
  return notices.flatMap((notice) => {
    const pet = pets.find((item) => item.id === notice.petId);
    return pet ? [petNoticeItem(notice, pet, { units, now, term, livesThere: true })] : [];
  });
}

/**
 * Lo que muestra el inicio, según el perfil y los módulos encendidos: solo se lee lo que se va a mostrar.
 * * Todo a la vez: cada área lee lo suyo sin depender de las demás, así el inicio tarda lo que la más lenta.
 */
export async function loadHome(context: HomeContext) {
  const { session, now, modules, term } = context;
  const [parking, { changes, ...visits }, reviews, parcels, announcements, events, lost, petNotices] =
    await Promise.all([
      loadParking(context),
      loadVisits(context),
      loadReviews(context),
      loadParcels(context),
      loadAnnouncements(context),
      loadEvents(context),
      loadLostPets(context),
      loadPetNotices(context),
    ]);
  return {
    resident: session.resident,
    unit: session.unit,
    now,
    modules,
    term,
    ...parking,
    ...visits,
    ...reviews,
    ...parcels,
    ...announcements,
    ...lost,
    events,
    petNotices,
    // * La tarjeta de estacionamientos y el aviso de plazos cambian con la hora: se vuelven a leer en ese momento.
    changes: [...parkingChanges([...parking.busy, ...parking.mine], now), ...changes],
  };
}

export type HomeData = Awaited<ReturnType<typeof loadHome>>;
