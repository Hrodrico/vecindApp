import { beforeEach, describe, expect, it } from "vitest";
import { activeSite } from "@/sites";
import { featureParents, isOptInToggle } from "@/lib/features";
import type { FeatureKey } from "@/types/site";
import {
  createAnnouncement,
  addLogbookEntry,
  answerLogbookComplaint,
  correctLogbookEntry,
  deleteAnnouncementTemplate,
  deleteLogbookPhrase,
  getLogbookEntries,
  getLogbookEntry,
  getLogbookPhrases,
  getOpenLogbookComplaints,
  saveLogbookPhrase,
  getAnnouncementTemplates,
  saveAnnouncementTemplate,
  getAnnouncement,
  getAnnouncementReadCounts,
  getAnnouncementReaders,
  markAnnouncementRead,
  publishAnnouncement,
  resolveAnnouncement,
  cancelParkingReservation,
  getEnabledModules,
  getParkingReservations,
  reserveParkingSpots,
  resetStoreForTests,
  getContractedToggles,
  isCommitteeResponsible,
  setCommitteeResponsible,
  setPlanToggle,
  setToggleEnabled,
  getEnabledFeatures,
  getBusySlots,
  getVisitorEntries,
  getUnitVisitorEntries,
  registerVisitorEntry,
  registerVisitorExit,
  createVisitorOccupancy,
  extendVisitorStay,
  findLastVisitor,
  staffCancelParkingReservation,
  addWallComment,
  addWallPhoto,
  createWallPost,
  createWallTag,
  deleteWallPost,
  getWallPhoto,
  getWallPost,
  getWallPosts,
  getWallTags,
  publishWallPost,
  setWallLike,
  createPerson,
  createPet,
  updatePerson,
  getPeople,
  movePerson,
  addVehicle,
  getUnitShortNames,
  getVehicles,
  createMaintenanceRequest,
  getMaintenanceRequests,
  getMaintenanceRequest,
  changeMaintenanceStatus,
  getPendingMaintenance,
  setMaintenanceSupport,
  addMaintenanceComment,
  editOwnMaintenance,
  withdrawOwnMaintenance,
  confirmMaintenance,
  getHousehold,
  getCommitteeEmail,
  getCommunityDirectory,
  moveDirectoryContact,
  saveBankAccount,
  saveDirectoryContact,
  saveDirectoryNote,
  updateDirectoryContactBasics,
  updateDirectoryNoteText,
  setCommitteeEmail,
  getFrequentVisitors,
  cancelVisitorPass,
  closeWorkPermit,
  createWorkPermit,
  extendWorkPermit,
  getWorkPermits,
  createVisitorPass,
  getNotifications,
  getLivingPeople,
  sendPetNotice,
  getVisitorPasses,
  requestFrequentVisitor,
  reviewFrequentVisitor,
  removeFrequentVisitor,
  addFrequentVisitorPlate,
  removeFrequentVisitorPlate,
  setFrequentVisitorLimit,
  removeMembership,
  retirePerson,
  setUnitRented,
  getUnits,
  getPets,
  setPersonActive,
} from "./data";

// * Datos del condominio activo: el test pasa con cualquier SITE_ID.
const { spots } = activeSite.config.parking;
const spot = spots.find((s) => !s.accessible) ?? spots[0];
const [unitA, unitB] = activeSite.demo.units;
const now = new Date("2026-12-01T15:10:00Z");

function reserve(unitId: string, startsAt: string, endsAt: string) {
  return reserveParkingSpots(
    {
      spotIds: [spot.id],
      unitId,
      residentId: "r",
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      acceptsAccessibleTerms: true,
    },
    now,
  );
}

beforeEach(() => resetStoreForTests());

describe("reserveParkingSpots", () => {
  it("guarda una reserva válida y la devuelve en las vigentes", async () => {
    const result = await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    expect(result.ok).toBe(true);
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });

  it("no guarda una reserva que choca con otra", async () => {
    await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    // * Misma hora de inicio: alineada con cualquier tamaño de bloque de la config.
    const result = await reserve(unitB.id, "2026-12-01T16:00:00Z", "2026-12-01T18:00:00Z");
    expect(result).toMatchObject({ ok: false, error: { code: "spot-taken" } });
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });

  it("guarda varias en el mismo horario, o ninguna si una choca", async () => {
    const request = {
      residentId: "r",
      startsAt: new Date("2026-12-01T16:00:00Z"),
      endsAt: new Date("2026-12-01T17:00:00Z"),
      acceptsAccessibleTerms: true,
    };
    const [first, second, third] = spots.map(({ id }) => id);
    const both = await reserveParkingSpots({ ...request, unitId: unitA.id, spotIds: [first, second] }, now);
    expect(both).toMatchObject({ ok: true, reservations: [{ spotId: first }, { spotId: second }] });
    const clash = await reserveParkingSpots({ ...request, unitId: unitB.id, spotIds: [third, second] }, now);
    expect(clash).toMatchObject({ ok: false, error: { code: "spot-taken" } });
    expect(await getParkingReservations({ from: now })).toHaveLength(2);
  });
});

describe("getParkingReservations", () => {
  it("filtra por vivienda", async () => {
    await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    await reserve(unitB.id, "2026-12-01T18:00:00Z", "2026-12-01T19:00:00Z");
    expect(await getParkingReservations({ from: now, unitId: unitB.id })).toHaveLength(1);
  });
});

describe("cancelParkingReservation", () => {
  it("anula una reserva futura de la propia vivienda", async () => {
    const result = await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    expect(await cancelParkingReservation(result.reservations[0].id, unitA.id, now)).toBe(true);
    expect(await getParkingReservations({ from: now })).toHaveLength(0);
  });

  it("libera desde ahora una reserva en curso", async () => {
    const result = await reserve(unitA.id, "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    await cancelParkingReservation(result.reservations[0].id, unitA.id, now);
    expect(result.reservations[0].endsAt).toBe(now.toISOString());
  });

  it("no permite cancelar reservas de otra vivienda", async () => {
    const result = await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    expect(await cancelParkingReservation(result.reservations[0].id, unitB.id, now)).toBe(false);
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });
});

describe("módulos", () => {
  const { modules } = activeSite.config;

  it("parten encendidos según los contratados en la config", async () => {
    expect(await getEnabledModules()).toEqual(modules);
  });

  it.runIf(modules.parking)("se apagan y se vuelven a encender sin perder las reservas", async () => {
    await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    await setToggleEnabled("parking", false);
    expect((await getEnabledModules()).parking).toBe(false);

    await setToggleEnabled("parking", true);
    expect((await getEnabledModules()).parking).toBe(true);
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });

  it.runIf(modules.community)("apagar Comunidad apaga sus secciones y al encenderla vuelven", async () => {
    await setToggleEnabled("community", false);
    const features = await getEnabledFeatures();
    // * Solo las secciones de Comunidad (ej: "Escanear documento" es de Visitas).
    const communityFeatures = (Object.keys(featureParents) as FeatureKey[]).filter(
      (key) => featureParents[key] === "community",
    );
    expect(communityFeatures.every((key) => !features[key])).toBe(true);
    await setToggleEnabled("community", true);
    // * Vuelven como estaban: las que parten apagadas siguen apagadas.
    expect(await getEnabledFeatures()).toEqual(
      Object.fromEntries(
        Object.entries(activeSite.config.features).map(([key, on]) => [key, on && !isOptInToggle(key as FeatureKey)]),
      ),
    );
  });

  it.runIf(activeSite.config.features.communityCommitteeEdits)(
    "las secciones que parten apagadas se encienden y se apagan",
    async () => {
      expect((await getEnabledFeatures()).communityCommitteeEdits).toBe(false);
      await setToggleEnabled("communityCommitteeEdits", true);
      expect((await getEnabledFeatures()).communityCommitteeEdits).toBe(true);
      await setToggleEnabled("communityCommitteeEdits", false);
      expect((await getEnabledFeatures()).communityCommitteeEdits).toBe(false);
    },
  );
});

describe("plan", () => {
  it.runIf(activeSite.config.modules.wall)(
    "quitar un módulo lo apaga y contratarlo de nuevo lo deja apagado hasta que lo enciendan",
    async () => {
      await setPlanToggle("wall", false);
      expect((await getContractedToggles()).modules.wall).toBe(false);
      expect((await getEnabledModules()).wall).toBe(false);

      await setPlanToggle("wall", true);
      expect((await getContractedToggles()).modules.wall).toBe(true);
      expect((await getEnabledModules()).wall).toBe(false);

      await setToggleEnabled("wall", true);
      expect((await getEnabledModules()).wall).toBe(true);
    },
  );
});

describe("responsables del comité", () => {
  const member = activeSite.demo.residents.find((resident) => resident.role === "committee");

  it.runIf(member)("la administración los marca y los quita; nadie más puede serlo", async () => {
    const id = member?.id ?? "";
    expect(await isCommitteeResponsible(id)).toBe(true);
    expect(await setCommitteeResponsible(id, false)).toEqual({ ok: true });
    expect(await isCommitteeResponsible(id)).toBe(false);

    const neighbor = activeSite.demo.residents.find((resident) => resident.role === "resident");
    expect((await setCommitteeResponsible(neighbor?.id ?? "", true)).ok).toBe(false);
  });
});

describe("directorio", () => {
  it("edita grupos, contactos, información útil y la cuenta", async () => {
    const before = await getCommunityDirectory();
    // * El grupo del comité sale de Vecinos: se prueba con otro.
    const index = before.groups.findIndex((g) => !g.fromPeople);
    const group = before.groups[index];
    expect(await saveDirectoryContact(group.id, null, { name: "Nueva Demo", role: "Vocal" })).toEqual({ ok: true });
    const added = (await getCommunityDirectory()).groups[index].contacts.at(-1);
    expect(added).toMatchObject({ name: "Nueva Demo", role: "Vocal" });

    await updateDirectoryContactBasics(added?.id ?? "", { phone: "+56 9 1234 5678" });
    const updated = (await getCommunityDirectory()).groups[index].contacts.at(-1);
    expect(updated).toMatchObject({ name: "Nueva Demo", phone: "+56 9 1234 5678", role: undefined });

    await moveDirectoryContact(added?.id ?? "", -1);
    const contacts = (await getCommunityDirectory()).groups[index].contacts;
    expect(contacts.at(-2)?.name).toBe("Nueva Demo");

    await saveBankAccount({ holder: "H", taxId: "11.111.111-1", bank: "B", accountType: "T", accountNumber: "1" });
    expect((await getCommunityDirectory()).bankAccount?.bank).toBe("B");

    await saveDirectoryNote(null, { title: "Nota", text: "Texto" });
    const note = (await getCommunityDirectory()).notes.at(-1);
    await updateDirectoryNoteText(note?.id ?? "", "Otro texto");
    expect((await getCommunityDirectory()).notes.at(-1)).toMatchObject({ title: "Nota", text: "Otro texto" });
  });

  it("arma el comité con las personas del perfil Comité y no deja agregarle contactos a mano", async () => {
    const committee = (await getCommunityDirectory()).groups.find((g) => g.fromPeople);
    const members = (await getPeople()).filter((p) => p.active && p.role === "committee");
    expect(committee?.contacts.map((c) => c.id).toSorted()).toEqual(members.map((p) => p.id).toSorted());
    expect(committee?.contacts.every((c) => c.phone === undefined)).toBe(true);
    expect((await saveDirectoryContact(committee?.id ?? "", null, { name: "A mano" })).ok).toBe(false);
  });

  it("quien lee no cambia el directorio guardado", async () => {
    const directory = await getCommunityDirectory();
    directory.groups[0].title = "Cambiado";
    expect((await getCommunityDirectory()).groups[0].title).not.toBe("Cambiado");
  });
});

describe("getBusySlots", () => {
  it("dice qué horarios están ocupados sin decir de quién son", async () => {
    await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    expect(await getBusySlots(now)).toEqual([
      { spotId: spot.id, startsAt: "2026-12-01T16:00:00.000Z", endsAt: "2026-12-01T17:00:00.000Z" },
    ]);
  });
});

describe("staffCancelParkingReservation", () => {
  it("cancela la reserva futura de cualquier vivienda y devuelve cómo era", async () => {
    const result = await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    const before = await staffCancelParkingReservation(result.reservations[0].id, now);
    expect(before).toMatchObject({ unitId: unitA.id, startsAt: result.reservations[0].startsAt });
    expect(before?.cancelledAt).toBeUndefined();
    expect(await getParkingReservations({ from: now })).toHaveLength(0);
  });

  it("libera desde ahora una en curso y no repite una ya cancelada", async () => {
    const result = await reserve(unitA.id, "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    expect(await staffCancelParkingReservation(result.reservations[0].id, now)).not.toBeNull();
    expect(result.reservations[0].endsAt).toBe(now.toISOString());
    expect(await staffCancelParkingReservation(result.reservations[0].id, now)).toBeNull();
  });
});

describe("visitas", () => {
  const visitor = { unitId: unitA.id, kind: "visit", firstName: "Juan", lastName: "Pérez", rut: "12345678-5" } as const;

  it("al registrar la salida libera la reserva en curso que ocupaba", async () => {
    const result = await reserve(unitA.id, "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    const entry = await registerVisitorEntry(
      {
        ...visitor,
        plate: "ABCD12",
        parking: "visitor_spot",
        spotId: spot.id,
        reservationId: result.reservations[0].id,
      },
      now,
    );
    expect(await getVisitorEntries({ open: true })).toHaveLength(1);

    const later = new Date("2026-12-01T16:00:00Z");
    expect(await registerVisitorExit(entry.id, later)).toEqual({ released: true });
    expect(result.reservations[0].endsAt).toBe(later.toISOString());
    expect(await getVisitorEntries({ open: true })).toHaveLength(0);
    expect(await registerVisitorExit(entry.id, later)).toBeNull();
  });

  it("sin reserva vinculada solo registra la salida", async () => {
    const entry = await registerVisitorEntry({ ...visitor, parking: "none" }, now);
    expect(await registerVisitorExit(entry.id, now)).toEqual({ released: false });
  });

  it("filtra por vivienda", async () => {
    await registerVisitorEntry({ ...visitor, parking: "none" }, now);
    await registerVisitorEntry({ ...visitor, unitId: unitB.id, parking: "none" }, now);
    expect(await getVisitorEntries({ unitId: unitB.id })).toHaveLength(1);
  });

  it("la vivienda ve sus visitas de los últimos 30 días, sin RUT, teléfono ni notas", async () => {
    const today = new Date();
    await registerVisitorEntry({ ...visitor, phone: "912345678", parking: "none" }, today);
    await registerVisitorEntry({ ...visitor, parking: "none" }, new Date(today.getTime() - 40 * 86_400_000));
    await registerVisitorEntry({ ...visitor, unitId: unitB.id, parking: "none" }, today);
    const entries = await getUnitVisitorEntries(unitA.id, new Date(today.getTime() - 365 * 86_400_000));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ firstName: "Juan", rut: undefined, phone: undefined, notes: undefined });
  });
});

describe("muro", () => {
  const writer = { author: { id: "eva", name: "Eva Demo", role: "events" as const, unitLabel: "Casa 3" } };
  const feed = async (viewerId = "ana", tagId?: string) =>
    (await getWallPosts({ offset: 0, limit: 30, viewerId, tagId })).posts;

  it("un borrador no aparece hasta publicarlo", async () => {
    const id = await createWallPost({ title: "Adornos", body: "" }, writer);
    expect(await feed()).toHaveLength(0);
    await publishWallPost(id);
    expect(await feed()).toMatchObject([{ id, title: "Adornos", author: { name: "Eva Demo", unitLabel: "Casa 3" } }]);
  });

  it("cuenta los me gusta y sabe si le gusta a quien mira", async () => {
    const id = await createWallPost({ title: "Corte de luz", body: "" }, writer);
    await publishWallPost(id);
    await setWallLike(id, "ana", true);
    await setWallLike(id, "beto", true);
    await setWallLike(id, "beto", false);
    expect(await feed("ana")).toMatchObject([{ likeCount: 1, likedByMe: true }]);
    expect(await feed("beto")).toMatchObject([{ likeCount: 1, likedByMe: false }]);
  });

  it("filtra por etiqueta y al borrar se van sus fotos y comentarios", async () => {
    await createWallTag("Navidad");
    const [tag] = await getWallTags();
    const id = await createWallPost({ title: "Navidad", body: "", tagId: tag.id }, writer);
    await addWallPhoto(id, { bytes: new Uint8Array([1]), type: "image/webp", width: 10, height: 10, sortOrder: 0 });
    await publishWallPost(id);
    const other = await createWallPost({ title: "Aviso", body: "" }, writer);
    await publishWallPost(other);
    await addWallComment(id, "¡Qué lindo!", { author: { id: "ana", name: "Ana Demo", role: "resident" } });

    const [post] = await feed("ana", tag.id);
    expect(post).toMatchObject({ id, comments: [{ body: "¡Qué lindo!", author: { role: "resident" } }] });
    const photoId = post.photos[0].id;
    expect(await getWallPhoto(photoId)).toMatchObject({ type: "image/webp" });

    await deleteWallPost(id);
    expect(await getWallPhoto(photoId)).toBeNull();
    expect((await feed()).map((p) => p.id)).toEqual([other]);
  });
});

describe("muro paginado", () => {
  const writer = { author: { id: "eva", name: "Eva Demo", role: "events" as const } };

  it("devuelve una página y el total, de la más nueva a la más antigua", async () => {
    for (let i = 1; i <= 7; i++) {
      const id = await createWallPost({ title: `Publicación ${i}`, body: "" }, writer);
      await publishWallPost(id);
      // * Fechas distintas para un orden estable.
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    const first = await getWallPosts({ offset: 0, limit: 6, viewerId: "ana" });
    const second = await getWallPosts({ offset: 6, limit: 6, viewerId: "ana" });
    expect(first.total).toBe(7);
    expect(first.posts.map((p) => p.title)[0]).toBe("Publicación 7");
    expect(second.posts.map((p) => p.title)).toEqual(["Publicación 1"]);
  });

  it("encuentra una publicación por id, pero no un borrador", async () => {
    const draft = await createWallPost({ title: "Borrador", body: "" }, writer);
    expect(await getWallPost(draft, "ana")).toBeNull();
    await publishWallPost(draft);
    expect(await getWallPost(draft, "ana")).toMatchObject({ title: "Borrador" });
  });
});

describe("visitas frecuentes y ocupación", () => {
  const visitor = { unitId: unitA.id, kind: "visit", firstName: "Juan", lastName: "Pérez", rut: "12345678-5" } as const;

  it("encuentra el último ingreso por patente o RUT", async () => {
    await registerVisitorEntry({ ...visitor, plate: "BBCC12", parking: "street" }, new Date("2026-12-01T10:00:00Z"));
    await registerVisitorEntry(
      { ...visitor, firstName: "Juanito", plate: "BBCC12", parking: "street" },
      new Date("2026-12-01T12:00:00Z"),
    );
    expect(await findLastVisitor({ plate: "BBCC12" })).toMatchObject({ firstName: "Juanito" });
    expect(await findLastVisitor({ rut: "12345678-5" })).toMatchObject({ firstName: "Juanito" });
    expect(await findLastVisitor({ rut: "11111111-1" })).toBeNull();
  });

  it("la ocupación de una visita cuenta como horario ocupado y no se cruza con otra", async () => {
    const startsAt = new Date("2026-12-01T15:10:00Z");
    const endsAt = new Date("2026-12-01T23:10:00Z");
    const occupancy = { spotId: spot.id, personId: "conserje", startsAt, endsAt, countsTowardLimit: true };
    const first = await createVisitorOccupancy({ ...occupancy, unitId: unitA.id });
    expect(first.ok).toBe(true);
    expect(await getBusySlots(now)).toHaveLength(1);
    expect(await createVisitorOccupancy({ ...occupancy, unitId: unitB.id })).toEqual({ ok: false, reason: "taken" });
  });

  it("la ocupación de un servicio no cuenta para el límite de la vivienda", async () => {
    const startsAt = new Date("2026-12-01T15:10:00Z");
    const endsAt = new Date("2026-12-01T23:10:00Z");
    await createVisitorOccupancy({
      unitId: unitA.id,
      spotId: spot.id,
      personId: "conserje",
      startsAt,
      endsAt,
      countsTowardLimit: false,
    });
    const [reservation] = await getParkingReservations({ from: now, unitId: unitA.id });
    expect(reservation.countsTowardLimit).toBe(false);
  });
});

describe("plazo de una visita", () => {
  const entered = new Date("2026-12-01T07:00:00Z");
  const due = new Date("2026-12-01T15:00:00Z");
  const visitor = {
    unitId: unitA.id,
    kind: "visit",
    firstName: "Juan",
    lastName: "Pérez",
    rut: "12345678-5",
    plate: "BBCC12",
  } as const;

  async function overdueVisitor() {
    const created = await createVisitorOccupancy({
      unitId: unitA.id,
      spotId: spot.id,
      personId: "conserje",
      startsAt: entered,
      endsAt: due,
      countsTowardLimit: true,
    });
    if (!created.ok) throw new Error("no se creó la ocupación");
    return registerVisitorEntry(
      { ...visitor, parking: "visitor_spot", spotId: spot.id, reservationId: created.reservationId },
      entered,
    );
  }

  it("pasado el plazo, el estacionamiento sigue ocupado mientras la visita no salga", async () => {
    const entry = await overdueVisitor();
    expect(await getBusySlots(now)).toEqual([
      { spotId: spot.id, startsAt: due.toISOString(), endsAt: "2026-12-01T16:10:00.000Z" },
    ]);
    await registerVisitorExit(entry.id, now);
    expect(await getBusySlots(now)).toEqual([]);
  });

  it("se extiende con una nota y no encima de otra reserva", async () => {
    const entry = await overdueVisitor();
    const until = new Date("2026-12-01T17:10:00Z");
    expect(await extendVisitorStay(entry.id, until, "Mayordoma autoriza 2 h", now)).toBe("ok");
    expect(await extendVisitorStay(entry.id, new Date("2026-12-01T18:10:00Z"), "Segunda", now)).toBe("ok");
    const [inside] = await getVisitorEntries({ open: true });
    expect(inside.notes).toBe("Mayordoma autoriza 2 h\nSegunda");

    await createVisitorOccupancy({
      unitId: unitB.id,
      spotId: spot.id,
      personId: "conserje",
      startsAt: new Date("2026-12-01T19:00:00Z"),
      endsAt: new Date("2026-12-01T20:00:00Z"),
      countsTowardLimit: true,
    });
    expect(await extendVisitorStay(entry.id, new Date("2026-12-01T19:30:00Z"), undefined, now)).toBe("taken");
    await registerVisitorExit(entry.id, now);
    expect(await extendVisitorStay(entry.id, until, undefined, now)).toBe("not-found");
  });
});

describe("mantención de vecinos (almacenamiento en memoria)", () => {
  beforeEach(() => resetStoreForTests());
  const base = { name: "Lucía Gómez", role: "resident" as const };

  it("pasar de RUT a pasaporte borra el RUT (nunca los dos)", async () => {
    const created = await createPerson({ ...base, rut: "12345678-5" }, { unitId: unitA.id, relation: "tenant" });
    expect(created.ok).toBe(true);
    await updatePerson(created.id ?? "", { ...base, foreignId: "AAB123456" });
    const person = (await getPeople()).find((p) => p.id === created.id);
    expect(person).toMatchObject({ foreignId: "AAB123456", rut: undefined });
  });

  it("no repite correo, RUT, pasaporte ni patente", async () => {
    await createPerson(
      { ...base, email: "lucia@demo.invalid", foreignId: "AAB123456" },
      { unitId: unitA.id, relation: "owner" },
    );
    expect(
      await createPerson({ ...base, email: "lucia@demo.invalid" }, { unitId: unitB.id, relation: "owner" }),
    ).toMatchObject({ ok: false });
    expect(
      await createPerson({ ...base, foreignId: "AAB123456" }, { unitId: unitB.id, relation: "owner" }),
    ).toMatchObject({
      ok: false,
      message: expect.stringContaining("pasaporte"),
    });
    expect(await addVehicle(unitA.id, "ZZZZ99")).toEqual({ ok: true });
    expect(await addVehicle(unitB.id, "ZZZZ99")).toMatchObject({ ok: false });
  });

  /** Una patente y dos gatos en la casa A; `where()` dice en qué casa están (undefined: ya no están). */
  async function household() {
    await addVehicle(unitA.id, "ZZZZ98");
    const vehicleIds = (await getVehicles()).filter((v) => v.plate === "ZZZZ98").map((v) => v.id);
    const petIds: string[] = [];
    for (const name of ["Michi", "Luna"]) {
      const pet = await createPet(unitA.id, { species: "cat", name });
      if (pet.ok && pet.id) petIds.push(pet.id);
    }
    const where = async () => {
      const [vehicles, pets] = [await getVehicles(), await getPets({})];
      return [
        ...vehicleIds.map((id) => vehicles.find((v) => v.id === id)?.unitId),
        ...petIds.map((id) => pets.find((p) => p.id === id)?.unitId),
      ];
    };
    return { vehicleIds, petIds, where };
  }
  const rented = async (id: string) => (await getUnits()).find((u) => u.id === id)?.rented;

  it("la mudanza lleva a la persona y los vehículos y mascotas indicados; su casa anterior sigue arrendada", async () => {
    const tenant = await createPerson(base, { unitId: unitA.id, relation: "tenant" });
    const { vehicleIds, petIds, where } = await household();
    const move = { fromUnitId: unitA.id, toUnitId: unitB.id, relation: "owner" as const };
    expect(await movePerson(tenant.id ?? "", { ...move, vehicleIds, petIds: petIds.slice(0, 1) })).toEqual({
      ok: true,
    });
    expect(await where()).toEqual([unitB.id, unitB.id, unitA.id]);
    expect((await getPeople()).find((p) => p.id === tenant.id)?.memberships).toEqual([
      { unitId: unitB.id, relation: "owner" },
    ]);
    expect(await rented(unitA.id)).toBe(true);
    expect(await rented(unitB.id)).toBeFalsy();
  });

  it("al irse del condominio salen solo los indicados", async () => {
    const tenant = await createPerson(base, { unitId: unitA.id, relation: "tenant" });
    const { vehicleIds, petIds, where } = await household();
    const some = { vehicleIds, petIds: petIds.slice(1) };
    expect(await retirePerson(tenant.id ?? "", unitA.id, some)).toEqual({ ok: true });
    expect(await where()).toEqual([undefined, unitA.id, undefined]);
    expect((await getPeople()).find((p) => p.id === tenant.id)?.active).toBe(false);
    expect(await rented(unitA.id)).toBe(true);
  });

  it("al quitar a alguien de la casa salen los indicados, y sigue en la app", async () => {
    const tenant = await createPerson(base, { unitId: unitA.id, relation: "tenant" });
    const { vehicleIds, petIds, where } = await household();
    expect(await removeMembership(tenant.id ?? "", unitA.id, { vehicleIds, petIds })).toEqual({ ok: true });
    expect(await where()).toEqual([undefined, undefined, undefined]);
    expect((await getPeople()).find((p) => p.id === tenant.id)).toMatchObject({ active: true, memberships: [] });
  });

  it("al arrendarla sale lo del dueño y su familia, y él sigue registrado; lo que registra el arrendatario se queda", async () => {
    const owner = await createPerson(base, { unitId: unitA.id, relation: "owner" });
    const son = await createPerson({ ...base, name: "Hijo" }, { unitId: unitA.id, relation: "other" });
    const { where } = await household();
    expect(await setUnitRented(unitA.id, true)).toEqual({ ok: true });
    expect(await where()).toEqual([undefined, undefined, undefined]);
    const active = async (id?: string) => (await getPeople()).find((p) => p.id === id)?.active;
    expect([await active(owner.id), await active(son.id)]).toEqual([true, false]);

    await addVehicle(unitA.id, "ZZZZ97");
    await createPerson({ ...base, name: "Arrendataria" }, { unitId: unitA.id, relation: "tenant" });
    expect(await getVehicles({ unitId: unitA.id })).toHaveLength(1);
    expect(await setUnitRented(unitA.id, false)).toMatchObject({ ok: false });
  });

  it("la llegada del primer arrendatario también saca lo del dueño", async () => {
    await createPerson(base, { unitId: unitA.id, relation: "owner" });
    const { where } = await household();
    await createPerson({ ...base, name: "Arrendataria" }, { unitId: unitA.id, relation: "tenant" });
    expect(await where()).toEqual([undefined, undefined, undefined]);
    expect(await rented(unitA.id)).toBe(true);
  });

  it("al irse la última persona se cancelan las reservas futuras de la casa; si alguien queda, siguen", async () => {
    await setUnitRented(unitA.id, true);
    const first = (await createPerson(base, { unitId: unitA.id, relation: "tenant" })).id ?? "";
    const second = (await createPerson({ ...base, name: "Pareja" }, { unitId: unitA.id, relation: "other" })).id ?? "";
    // * Desde el reloj real, porque cancelar mira la hora actual. En una o dos horas más, a la hora en punto: "mañana" a
    // * una hora fija se sale de la anticipación máxima (24 horas) según a qué hora corra el test.
    const hour = 60 * 60 * 1000;
    const from = new Date((Math.ceil(Date.now() / hour) + 1) * hour);
    const count = async () => (await getParkingReservations({ from, unitId: unitA.id })).length;
    const result = await reserveParkingSpots(
      {
        spotIds: [spot.id],
        unitId: unitA.id,
        residentId: first,
        startsAt: from,
        endsAt: new Date(from.getTime() + 60 * 60 * 1000),
        acceptsAccessibleTerms: true,
      },
      new Date(),
    );
    expect(result).toMatchObject({ ok: true });
    await setPersonActive(first, false);
    expect(await count()).toBe(1);
    await setPersonActive(second, false);
    expect(await count()).toBe(0);
  });

  it("arrendada, el dueño no recibe lo de la casa ni participa en el muro; al volver, sí", async () => {
    const owner = (await createPerson(base, { unitId: unitA.id, relation: "owner" })).id ?? "";
    await setUnitRented(unitA.id, true);
    const tenant =
      (await createPerson({ ...base, name: "Arrendataria" }, { unitId: unitA.id, relation: "tenant" })).id ?? "";
    const { petIds } = await household();
    await sendPetNotice(petIds[0], { reason: "loose" }, "caseta");
    const kinds = async (id: string) => (await getNotifications(id)).map((item) => item.kind);
    expect(await kinds(owner)).not.toContain("pet-notice");
    expect(await kinds(tenant)).toContain("pet-notice");
    const homes = async () => (await getLivingPeople()).find((p) => p.id === owner)?.memberships;
    expect(await homes()).toEqual([]);
    expect((await getHousehold(unitA.id)).map((p) => p.id)).not.toContain(owner);

    const comment = () =>
      addWallComment("post", "Hola", { author: { id: owner, name: base.name, role: "resident", unitLabel: "Casa" } });
    await expect(comment()).rejects.toThrow("Tu casa está arrendada");
    await setPersonActive(tenant, false);
    expect(await setUnitRented(unitA.id, false)).toEqual({ ok: true });
    await expect(comment()).resolves.toBeUndefined();
    expect(await homes()).toHaveLength(1);
  });
});

describe("mantención (almacenamiento en memoria)", () => {
  beforeEach(() => resetStoreForTests());
  const neighbor = { id: "ana", unitIds: [unitA.id], manager: false };
  const other = { id: "beto", unitIds: [unitB.id], manager: false };
  const manager = { id: "carla", unitIds: [], manager: true };
  const base = { title: "Filtración", description: "", category: "other", priority: "urgent" as const };
  const all = { statuses: ["open", "in_progress", "resolved", "discarded"] as const, page: 1, perPage: 50 };

  it("las de vivienda las ven esa vivienda y la gestión; las comunes, todos", async () => {
    const seen = async (viewer: typeof neighbor) =>
      (await getMaintenanceRequests({ ...all, statuses: [...all.statuses], viewer })).total;
    // * Cada uno parte viendo distintas solicitudes demo: se mide cuánto suma cada una nueva.
    const before = { other: await seen(other), neighbor: await seen(neighbor), manager: await seen(manager) };
    await createMaintenanceRequest({ ...base, scope: "unit", unitId: unitA.id }, { id: "ana", name: "Ana" });
    await createMaintenanceRequest({ ...base, scope: "common" }, { id: "ana", name: "Ana" });
    expect(await seen(other)).toBe(before.other + 1);
    expect(await seen(neighbor)).toBe(before.neighbor + 2);
    expect(await seen(manager)).toBe(before.manager + 2);
  });

  it("la gestión la resuelve: historial con nota, y el costo solo lo ve la gestión", async () => {
    const id = await createMaintenanceRequest({ ...base, scope: "common" }, { id: "ana", name: "Ana" });
    const pending = (await getPendingMaintenance(manager)).length;
    await changeMaintenanceStatus(
      id,
      { status: "resolved", note: "Listo", provider: "Gasfíter", amount: 30000 },
      { name: "Carla" },
    );
    expect(await getPendingMaintenance(manager)).toHaveLength(pending - 1);
    const forNeighbor = await getMaintenanceRequest(id, neighbor);
    expect(forNeighbor).toMatchObject({
      status: "resolved",
      updates: [{ status: "resolved", note: "Listo", authorName: "Carla" }],
    });
    expect(forNeighbor?.resolvedAt).toBeDefined();
    expect(forNeighbor?.cost).toBeUndefined();
    expect((await getMaintenanceRequest(id, manager))?.cost).toEqual({ provider: "Gasfíter", amount: 30000 });
  });

  it('"A mí también me pasa": cuenta los apoyos de una común pendiente', async () => {
    const common = await createMaintenanceRequest({ ...base, scope: "common" }, { id: "ana", name: "Ana" });
    const own = await createMaintenanceRequest(
      { ...base, scope: "unit", unitId: unitA.id },
      { id: "ana", name: "Ana" },
    );
    expect(await setMaintenanceSupport(common, "beto", true)).toEqual({ ok: true });
    expect(await setMaintenanceSupport(common, "beto", true)).toEqual({ ok: true });
    expect(await getMaintenanceRequest(common, other)).toMatchObject({ supportCount: 1, supportedByMe: true });
    expect(await getMaintenanceRequest(common, neighbor)).toMatchObject({ supportCount: 1, supportedByMe: false });
    await setMaintenanceSupport(common, "beto", false);
    expect((await getMaintenanceRequest(common, other))?.supportCount).toBe(0);
    expect((await setMaintenanceSupport(own, "beto", true)).ok).toBe(false);
  });

  it("quien reportó edita o retira la suya solo mientras sigue abierta", async () => {
    const id = await createMaintenanceRequest({ ...base, scope: "common" }, { id: "ana", name: "Ana" });
    const edit = {
      title: "Filtración en el baño",
      description: "Gotea",
      category: "other",
      priority: "normal" as const,
    };
    expect((await editOwnMaintenance(id, "beto", edit)).ok).toBe(false);
    expect(await editOwnMaintenance(id, "ana", edit)).toEqual({ ok: true });
    expect(await getMaintenanceRequest(id, neighbor)).toMatchObject(edit);
    expect(await withdrawOwnMaintenance(id, "ana")).toEqual({ ok: true });
    expect(await getMaintenanceRequest(id, neighbor)).toMatchObject({
      status: "discarded",
      updates: [{ status: "discarded", note: "Retirada por quien la reportó." }],
    });
    // * Sin su nombre: el historial lo ve todo el condominio.
    expect((await getMaintenanceRequest(id, other))?.updates[0].authorName).toBeUndefined();
    expect((await editOwnMaintenance(id, "ana", edit)).ok).toBe(false);
  });

  it("¿quedó resuelto?: quien reportó reabre o confirma; la gestión solo la cierra", async () => {
    const id = await createMaintenanceRequest({ ...base, scope: "common" }, { id: "ana", name: "Ana" });
    const ana = { id: "ana", name: "Ana", manager: false };
    const carla = { id: "carla", name: "Carla", manager: true };
    expect((await confirmMaintenance(id, { ok: true }, ana)).ok).toBe(false);
    await changeMaintenanceStatus(id, { status: "resolved" }, { name: "Carla" });
    expect((await confirmMaintenance(id, { ok: false }, carla)).ok).toBe(false);
    expect(await confirmMaintenance(id, { ok: false, note: "Sigue goteando" }, ana)).toEqual({ ok: true });
    expect(await getMaintenanceRequest(id, neighbor)).toMatchObject({ status: "open", resolvedAt: undefined });
    await changeMaintenanceStatus(id, { status: "resolved" }, { name: "Carla" });
    expect(await confirmMaintenance(id, { ok: true }, carla)).toEqual({ ok: true });
    const closed = await getMaintenanceRequest(id, neighbor);
    expect(closed?.confirmedAt).toBeDefined();
    expect(closed?.confirmedByReporter).toBe(false);
    // * Al reabrirla, la confirmación anterior ya no vale.
    await changeMaintenanceStatus(id, { status: "open" }, { name: "Carla" });
    expect((await getMaintenanceRequest(id, neighbor))?.confirmedAt).toBeUndefined();
  });

  it("preguntas y respuestas en el detalle, con su autor", async () => {
    const id = await createMaintenanceRequest({ ...base, scope: "common" }, { id: "ana", name: "Ana" });
    const ana = { id: "ana", name: "Ana", manager: false };
    expect(await addMaintenanceComment(id, "¿Cuándo vienen?", ana)).toEqual({ ok: true });
    await addMaintenanceComment(id, "El lunes", { id: "carla", name: "Carla", manager: true });
    // * El nombre de un vecino no se guarda (lo leería todo el condominio); el de la gestión, sí.
    const comments = (await getMaintenanceRequest(id, manager))?.comments;
    expect(comments?.[0].authorName).toBeUndefined();
    expect(comments).toMatchObject([
      { body: "¿Cuándo vienen?", authorId: "ana", byReporter: true },
      { body: "El lunes", authorId: "carla", authorName: "Carla", byReporter: false },
    ]);
    // * Como maintenance_comment_authors(): al resto no le llega quién escribió, solo si fue quien la reportó.
    expect((await getMaintenanceRequest(id, other))?.comments).toMatchObject([
      { authorId: undefined, byReporter: true },
      { authorId: undefined, byReporter: false },
    ]);
  });

  it("quién reportó solo lo ve la gestión", async () => {
    const id = await createMaintenanceRequest({ ...base, scope: "common" }, { id: "ana", name: "Ana" });
    expect((await getMaintenanceRequest(id, manager))?.reporterName).toBe("Ana");
    expect((await getMaintenanceRequest(id, other))?.reporterName).toBeUndefined();
    const { requests } = await getMaintenanceRequests({ ...all, statuses: ["open"], viewer: other });
    expect(requests.every((request) => request.reporterName === undefined)).toBe(true);
    // * Ni su id, que se cruza con su nombre en el muro: solo lo recibe quien la reportó (y la gestión).
    expect(requests.every((request) => request.reporterId === undefined)).toBe(true);
    expect((await getMaintenanceRequest(id, { ...other, id: "ana" }))?.reporterId).toBe("ana");
  });
});

describe("personas de una vivienda (certificado de residencia)", () => {
  beforeEach(() => resetStoreForTests());

  it("entrega las personas activas de esa vivienda y de ninguna otra", async () => {
    const { residents } = activeSite.demo;
    const unitId = residents.find((r) => r.unitId)?.unitId ?? "";
    const expected = residents.filter((r) => r.unitId === unitId).map((r) => r.id);
    const household = await getHousehold(unitId);
    expect(household.map((person) => person.id).toSorted()).toEqual(expected.toSorted());
    expect(household.every((person) => "name" in person && !("email" in person))).toBe(true);
  });

  it("guarda y borra el correo del comité en su grupo del directorio", async () => {
    expect(await setCommitteeEmail("comite@example.com")).toEqual({ ok: true });
    expect(await getCommitteeEmail()).toBe("comite@example.com");
    const group = (await getCommunityDirectory()).groups.find((g) => g.key === "committee");
    expect(group?.email).toBe("comite@example.com");
    await setCommitteeEmail(null);
    expect(await getCommitteeEmail()).toBeNull();
  });
});

describe("nombres cortos por vivienda", () => {
  it("entrega solo el nombre corto de las personas activas de cada vivienda", async () => {
    const names = await getUnitShortNames();
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => n.name.split(" ").length <= 2)).toBe(true);
    expect(names.every((n) => Object.keys(n).toSorted().join() === "name,unitId")).toBe(true);
  });
});

describe("visitas frecuentes (almacenamiento en memoria)", () => {
  beforeEach(() => resetStoreForTests());
  const ana = { firstName: "Ana", lastName: "Pérez", rut: "12345678-5", plates: ["BBCC12"] };
  const neighbor = (personId: string) => ({ personId, admin: false });
  const admin = { personId: "administracion", admin: true };
  const active = ["pending", "approved"] as const;

  it("lo que pide la vivienda queda pendiente; lo que carga la administración, aprobado", async () => {
    await requestFrequentVisitor({ ...ana, unitId: unitA.id }, neighbor("v1"));
    await requestFrequentVisitor({ ...ana, rut: "11111111-1", unitId: unitA.id }, admin);
    const list = await getFrequentVisitors({ unitId: unitA.id, statuses: [...active] });
    expect(list.map((v) => [v.rut, v.status, v.plates[0]?.approved])).toEqual([
      ["12345678-5", "pending", false],
      ["11111111-1", "approved", true],
    ]);
  });

  it("respeta el límite por vivienda y no repite a la misma persona en una vivienda", async () => {
    await setFrequentVisitorLimit(1);
    expect(await requestFrequentVisitor({ ...ana, unitId: unitA.id }, neighbor("v1"))).toMatchObject({ ok: true });
    expect(await requestFrequentVisitor({ ...ana, rut: "11111111-1", unitId: unitA.id }, neighbor("v1"))).toMatchObject(
      {
        ok: false,
        message: expect.stringContaining("máximo de 1"),
      },
    );
    await setFrequentVisitorLimit(5);
    expect(await requestFrequentVisitor({ ...ana, unitId: unitA.id }, neighbor("v1"))).toMatchObject({ ok: false });
    // * La misma persona sí puede ser frecuente de otra vivienda (cada una se aprueba aparte).
    expect(await requestFrequentVisitor({ ...ana, unitId: unitB.id }, neighbor("v2"))).toMatchObject({ ok: true });
  });

  it("el visto bueno aprueba con sus patentes; rechazar una patente nueva la borra", async () => {
    const { id = "" } = await requestFrequentVisitor({ ...ana, unitId: unitA.id }, neighbor("v1"));
    await reviewFrequentVisitor(id, true, "Bienvenida", admin);
    await addFrequentVisitorPlate(id, "XXYY11", neighbor("v1"));
    let [visitor] = await getFrequentVisitors({ unitId: unitA.id, statuses: ["approved"] });
    expect(visitor.plates.map((p) => [p.plate, p.approved])).toEqual([
      ["BBCC12", true],
      ["XXYY11", false],
    ]);
    await reviewFrequentVisitor(id, false, undefined, admin);
    [visitor] = await getFrequentVisitors({ unitId: unitA.id, statuses: ["approved"] });
    expect(visitor).toMatchObject({ status: "approved", plates: [{ plate: "BBCC12" }] });
  });

  it("quitar acceso es inmediato: patente y baja", async () => {
    const { id = "" } = await requestFrequentVisitor({ ...ana, unitId: unitA.id }, admin);
    const [visitor] = await getFrequentVisitors({ unitId: unitA.id, statuses: ["approved"] });
    await removeFrequentVisitorPlate(visitor.plates[0].id);
    expect((await getFrequentVisitors({ unitId: unitA.id, statuses: ["approved"] }))[0].plates).toEqual([]);
    await removeFrequentVisitor(id, neighbor("v1"));
    expect(await getFrequentVisitors({ unitId: unitA.id, statuses: [...active] })).toEqual([]);
  });

  it("quien deja la vivienda o se da de baja deja de dar acceso; las de otros siguen", async () => {
    const tenant = await createPerson(
      { name: "Arrendatario", role: "resident" },
      { unitId: unitA.id, relation: "tenant" },
    );
    const partner = await createPerson({ name: "Pareja", role: "resident" }, { unitId: unitA.id, relation: "tenant" });
    await requestFrequentVisitor({ ...ana, unitId: unitA.id }, neighbor(tenant.id ?? ""));
    await requestFrequentVisitor({ ...ana, rut: "11111111-1", unitId: unitA.id }, neighbor(partner.id ?? ""));
    await removeMembership(tenant.id ?? "", unitA.id);
    expect((await getFrequentVisitors({ unitId: unitA.id, statuses: [...active] })).map((v) => v.rut)).toEqual([
      "11111111-1",
    ]);
    await setPersonActive(partner.id ?? "", false);
    expect(await getFrequentVisitors({ unitId: unitA.id, statuses: [...active] })).toEqual([]);
  });

  it("en una mudanza se las lleva todas, sin nuevo visto bueno y si caben; la que ya está allá se da de baja", async () => {
    const tenant = await createPerson(
      { name: "Arrendatario", role: "resident" },
      { unitId: unitA.id, relation: "tenant" },
    );
    const by = neighbor(tenant.id ?? "");
    const take = await requestFrequentVisitor({ ...ana, unitId: unitA.id }, by);
    await reviewFrequentVisitor(take.id ?? "", true, undefined, admin);
    await requestFrequentVisitor({ ...ana, rut: "11111111-1", unitId: unitA.id }, by);
    const move = {
      fromUnitId: unitA.id,
      toUnitId: unitB.id,
      vehicleIds: [],
      petIds: [],
    };

    await setFrequentVisitorLimit(1);
    await requestFrequentVisitor({ ...ana, rut: "11111111-1", unitId: unitB.id }, admin);
    expect(await movePerson(tenant.id ?? "", move)).toMatchObject({
      ok: false,
      message: expect.stringContaining("máximo"),
    });

    await setFrequentVisitorLimit(10);
    expect(await movePerson(tenant.id ?? "", move)).toEqual({ ok: true });
    expect(await getFrequentVisitors({ unitId: unitA.id, statuses: [...active] })).toEqual([]);
    const moved = await getFrequentVisitors({ unitId: unitB.id, statuses: [...active] });
    expect(moved.map((v) => [v.rut, v.status]).toSorted()).toEqual([
      ["11111111-1", "approved"],
      ["12345678-5", "approved"],
    ]);
  });
});

describe("visitas autorizadas con QR (almacenamiento en memoria)", () => {
  beforeEach(() => resetStoreForTests());
  const today = "2026-12-01";
  const ana = {
    unitId: unitA.id,
    visitOn: today,
    firstName: "Ana",
    lastName: "Pérez",
    rut: "12345678-5",
    skipCall: true,
  };
  const entry = {
    unitId: unitA.id,
    kind: "visit" as const,
    firstName: "Ana",
    lastName: "Pérez",
    rut: "12345678-5",
    parking: "none" as const,
    registeredBy: "conserjeria",
  };

  it("sirve una sola vez", async () => {
    const { id } = await createVisitorPass(ana, "v1", today);
    await registerVisitorEntry({ ...entry, visitorPassId: id }, now);
    expect((await getVisitorPasses({ id }))[0].usedAt).toBe(now.toISOString());
    await expect(registerVisitorEntry({ ...entry, visitorPassId: id }, now)).rejects.toThrow();
    expect(await cancelVisitorPass(id ?? "")).toMatchObject({ ok: false });
  });

  it("una empresa puede llegar en varios vehículos y la administración recibe el aviso", async () => {
    const admin = await createPerson({ name: "Adela Admin", role: "admin" });
    const { id } = await createVisitorPass({ ...ana, skipCall: false, company: "Aires Sur" }, "v1", today);
    const contractor = { ...entry, kind: "contractor" as const, company: "Aires Sur", visitorPassId: id };
    await registerVisitorEntry(contractor, now);
    await registerVisitorEntry({ ...contractor, rut: "11111111-1" }, new Date(now.getTime() + 60_000));
    expect((await getVisitorPasses({ id }))[0].usedAt).toBe(now.toISOString());
    expect(await getNotifications(admin.id ?? "")).toEqual([
      expect.objectContaining({ kind: "contractor-authorized", company: "Aires Sur", visitOn: today }),
    ]);
  });

  it("no repite a la persona el mismo día y, anulada, se puede volver a autorizar", async () => {
    const { id } = await createVisitorPass(ana, "v1", today);
    expect(await createVisitorPass(ana, "v1", today)).toMatchObject({ ok: false });
    expect(await createVisitorPass({ ...ana, visitOn: "2026-12-02" }, "v1", today)).toMatchObject({ ok: true });
    await cancelVisitorPass(id ?? "");
    expect(await createVisitorPass(ana, "v1", today)).toMatchObject({ ok: true });
  });

  it("deja de servir si quien la pidió deja la vivienda", async () => {
    const owner = await createPerson({ name: "Dueña", role: "resident" }, { unitId: unitA.id, relation: "owner" });
    const { id } = await createVisitorPass(ana, owner.id ?? "", today);
    await setPersonActive(owner.id ?? "", false);
    expect((await getVisitorPasses({ id }))[0].cancelledAt).toBeDefined();
  });
});

describe("permiso por obra", () => {
  const spot = activeSite.config.parking.spots.filter((item) => !item.accessible)[0];
  const input = {
    unitId: unitA.id,
    spotId: spot.id,
    plate: "BBCC12",
    description: "Cambio de piso",
    startsOn: "2026-12-03",
    endsOn: "2026-12-05",
    schedule: "daytime" as const,
  };
  const holder = { personId: "v1", isHolder: true, isAdministration: false };
  const admin = { personId: "a1", isHolder: false, isAdministration: true };
  const from = new Date(now);
  const slots = async () => (await getBusySlots(from)).filter((slot) => slot.spotId === spot.id);

  it("ocupa su estacionamiento, se extiende y al terminar lo libera entero", async () => {
    expect(await createWorkPermit(input, holder, now)).toEqual({ ok: true });
    expect(await slots()).toHaveLength(3);
    const [permit] = await getWorkPermits({ unitId: unitA.id });
    expect(await extendWorkPermit(permit.id, "2026-12-07", admin, now)).toEqual({ ok: true });
    expect(await slots()).toHaveLength(5);
    expect(await closeWorkPermit(permit.id, undefined, holder, now)).toEqual({ ok: true });
    expect(await slots()).toHaveLength(0);
    expect(await closeWorkPermit(permit.id, undefined, holder, now)).toMatchObject({ ok: false });
  });

  it("un día suelto no se cancela ni se libera", async () => {
    await createWorkPermit(input, holder, now);
    const [slot] = await getParkingReservations({ from, unitId: unitA.id });
    expect(await cancelParkingReservation(slot.id, unitA.id, now)).toBe(false);
    expect(await staffCancelParkingReservation(slot.id, now)).toBeNull();
  });

  it("no ocupa un estacionamiento ya tomado ni da dos a la misma casa", async () => {
    await createWorkPermit(input, holder, now);
    expect(await createWorkPermit({ ...input, unitId: unitB.id }, holder, now)).toMatchObject({ ok: false });
    expect(await createWorkPermit({ ...input, startsOn: "2026-12-10" }, admin, now)).toMatchObject({ ok: false });
  });

  it("termina si quien lo registró deja la vivienda", async () => {
    const owner = await createPerson({ name: "Dueña", role: "resident" }, { unitId: unitA.id, relation: "owner" });
    await createWorkPermit(input, { ...holder, personId: owner.id ?? "" }, new Date());
    await setPersonActive(owner.id ?? "", false);
    expect(await slots()).toHaveLength(0);
  });
});

describe("avisos (almacenamiento en memoria)", () => {
  const [home, other] = activeSite.demo.units;
  const today = "2026-12-14";
  const base = { title: "Corte", body: "", visibleUntil: today, kind: "works" as const, unitIds: [], push: false };
  const booth = { id: "caseta", role: "concierge" as const };
  const neighbor = { personId: "vecino", unitIds: [home.id], publisher: false, today };
  const publisher = { ...neighbor, personId: "caseta", unitIds: [], publisher: true };

  async function publish(input: Partial<Parameters<typeof createAnnouncement>[0]> = {}) {
    const created = await createAnnouncement({ ...base, ...input }, booth);
    if (!created.ok || !created.id) throw new Error("No se creó el aviso.");
    await publishAnnouncement(created.id);
    return created.id;
  }

  beforeEach(resetStoreForTests);

  it("un borrador no se ve hasta publicarlo", async () => {
    const created = await createAnnouncement(base, booth);
    expect(await getAnnouncement(created.id!, publisher)).toBeNull();
    await publishAnnouncement(created.id!);
    expect(await getAnnouncement(created.id!, neighbor)).toMatchObject({ title: "Corte", read: false });
  });

  it("el de otra vivienda no lo ve el vecino, sí quien publica", async () => {
    const id = await publish({ unitIds: [other.id] });
    expect(await getAnnouncement(id, neighbor)).toBeNull();
    expect(await getAnnouncement(id, publisher)).not.toBeNull();
  });

  it("lo perdido deja de verse para el vecino al cerrarse", async () => {
    const id = await publish({ kind: "lost_found" });
    await resolveAnnouncement(id, true);
    expect(await getAnnouncement(id, neighbor)).toBeNull();
    await resolveAnnouncement(id, false);
    expect(await getAnnouncement(id, neighbor)).not.toBeNull();
  });

  it("a quien lo publica también le llega, aunque sea para otras casas", async () => {
    const author = activeSite.demo.residents.find((resident) => resident.role === "concierge")!;
    const created = await createAnnouncement({ ...base, unitIds: [other.id] }, { ...booth, id: author.id });
    await publishAnnouncement(created.id!);
    const mine = (await getNotifications(author.id)).filter((item) => "announcementId" in item);
    expect(mine).toEqual([expect.objectContaining({ kind: "announcement", announcementId: created.id, readAt: null })]);
  });

  it("cuenta viviendas, no personas, y dice quién lo leyó", async () => {
    const person = activeSite.demo.residents.find((resident) => resident.unitId === home.id)!;
    const id = await publish({ unitIds: [home.id, other.id] });
    await markAnnouncementRead(id, person.id);
    await markAnnouncementRead(id, person.id);
    expect(await getAnnouncementReadCounts([id])).toEqual({ [id]: { read: 1, total: 2 } });
    expect(await getAnnouncementReaders(id)).toMatchObject([{ name: person.name, unitLabel: home.label }]);
  });
});

describe("avisos rápidos (almacenamiento en memoria)", () => {
  const template = { kind: "service" as const, title: "Portón abierto", body: "", visibleDays: 0, push: false };

  beforeEach(resetStoreForTests);

  it("agrega, corrige y borra; el título no se repite aunque cambien las mayúsculas", async () => {
    const before = (await getAnnouncementTemplates()).length;
    expect(await saveAnnouncementTemplate(template)).toEqual({ ok: true });
    expect((await saveAnnouncementTemplate({ ...template, title: "PORTÓN ABIERTO" })).ok).toBe(false);
    const saved = (await getAnnouncementTemplates()).find((item) => item.title === template.title)!;
    expect(await saveAnnouncementTemplate({ ...template, visibleDays: 1 }, saved.id)).toEqual({ ok: true });
    expect((await getAnnouncementTemplates()).find((item) => item.id === saved.id)?.visibleDays).toBe(1);
    expect(await deleteAnnouncementTemplate(saved.id)).toEqual({ ok: true });
    expect(await getAnnouncementTemplates()).toHaveLength(before);
    expect((await deleteAnnouncementTemplate(saved.id)).ok).toBe(false);
  });
});

describe("libro de novedades (almacenamiento en memoria)", () => {
  const booth = activeSite.demo.residents.find((resident) => resident.role === "concierge")!;
  const admin = activeSite.demo.residents.find((resident) => resident.role === "admin")!;
  const [home] = activeSite.demo.units;
  const complaint = {
    kind: "complaint" as const,
    occurredAt: new Date().toISOString(),
    activity: "Ruidos molestos",
    notes: "",
    unitId: home.id,
  };

  beforeEach(resetStoreForTests);

  it("un reclamo queda abierto y avisa a la administración, que lo cierra y se va el aviso", async () => {
    const added = await addLogbookEntry(complaint, booth);
    if (!added.ok || !added.id) throw new Error("No se anotó.");
    expect((await getOpenLogbookComplaints()).map((entry) => entry.id)).toContain(added.id);
    const notice = (await getNotifications(admin.id)).find((item) => item.kind === "logbook-complaint");
    expect(notice).toMatchObject({ entryId: added.id, activity: "Ruidos molestos", unitLabel: home.label });

    await answerLogbookComplaint(added.id, { response: "Se habló con la casa.", close: true }, admin);
    expect(await getLogbookEntry(added.id)).toMatchObject({
      status: "closed",
      response: "Se habló con la casa.",
      responderRole: "admin",
    });
    expect((await getNotifications(admin.id)).some((item) => item.kind === "logbook-complaint")).toBe(false);
  });

  it("una novedad no lleva vivienda ni estado; corregirla deja lo que decía", async () => {
    const added = await addLogbookEntry({ ...complaint, kind: "novelty", activity: "Ronda" }, booth);
    const id = added.ok ? added.id! : "";
    expect(await getLogbookEntry(id)).toMatchObject({ unitId: null, status: null });
    await correctLogbookEntry(id, { activity: "Ronda perimetral", notes: "", unitId: null });
    const entry = await getLogbookEntry(id);
    expect(entry).toMatchObject({ activity: "Ronda perimetral", versions: [{ activity: "Ronda" }] });
    expect(entry?.editedAt).toBeTruthy();
    const hour = 3_600_000;
    const range = { from: new Date(Date.now() - hour).toISOString(), to: new Date(Date.now() + hour).toISOString() };
    expect((await getLogbookEntries(range)).map((item) => item.id)).toContain(id);
  });

  it("frases rápidas: no se repiten y se borran", async () => {
    const before = (await getLogbookPhrases()).length;
    expect(await saveLogbookPhrase({ text: "Portón revisado", notes: "Con candado" })).toEqual({ ok: true });
    expect((await saveLogbookPhrase({ text: "PORTÓN REVISADO", notes: "" })).ok).toBe(false);
    const saved = (await getLogbookPhrases()).find((phrase) => phrase.text === "Portón revisado")!;
    expect(saved.notes).toBe("Con candado");
    expect(await deleteLogbookPhrase(saved.id)).toEqual({ ok: true });
    expect(await getLogbookPhrases()).toHaveLength(before);
  });
});
