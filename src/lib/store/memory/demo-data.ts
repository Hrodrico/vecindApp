import { activeSite } from "@/sites";
import { DEFAULT_PARCEL_SETTINGS } from "@/lib/parcels";
import type {
  AnnouncementTemplate,
  NotificationData,
  Person,
  Resident,
  ResidentRole,
  Vehicle,
  PrivacyContact,
} from "@/types/content";
import { addMonths } from "@/lib/concierge-shifts";
import { DEFAULT_CONCIERGE_SETTINGS, nextShiftChange } from "@/lib/concierges";
import { addDays, localDate, zonedToUtc } from "@/lib/datetime";
import { shortName } from "@/lib/wall";
import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy";
import type { StoredNotification, CertificateStore, Store, StoredConcierge, StoredShift } from "./state-types";

export const emptyCertificates = (): CertificateStore => ({
  issuer: null,
  signature: null,
  logo: null,
  nextFolio: 1,
  issued: [],
});

export const demoConcierges = (): StoredConcierge[] =>
  (demo.concierges ?? []).map((input, i) => ({
    ...input,
    id: `conserje-${i + 1}`,
    status: "approved",
    kind: "regular",
    lockedUntil: null,
    failedAttempts: 0,
    createdAt: new Date(0).toISOString(),
    // * Como las personas del demo, ya leyó el aviso; un reemplazo nuevo sí lo ve.
    privacyNoticeRead: PRIVACY_NOTICE_VERSION,
  }));

export const { config, demo } = activeSite;

/**
 * Turnos de ejemplo del mes pasado y de lo que va de este, hasta ayer (hoy lo escribe quien se identifique en la
 * demo): los conserjes se alternan cada dos días y se reparten día y noche, con algún relevo anticipado y un turno en
 * que nadie se identificó.
 */
export function demoConciergeShifts(now = new Date()): StoredShift[] {
  const concierges = demoConcierges();
  if (concierges.length === 0) return [];
  const today = localDate(now, config.timeZone);
  const times = DEFAULT_CONCIERGE_SETTINGS.shiftTimes;
  const shifts: StoredShift[] = [];
  const first = `${addMonths(today.slice(0, 7), -1)}-01`;
  for (let day = first, index = 0; day < today; day = addDays(day, 1), index++)
    times.forEach((time, position) => {
      const slot = zonedToUtc(day, time, config.timeZone);
      if (!slot || (index % 11 === 6 && position === 1)) return;
      const startedAt = new Date(slot.getTime() + ((index * 7 + position * 3) % 9) * 60_000);
      const endsAt = nextShiftChange(startedAt, times, config.timeZone);
      if (endsAt > now) return;
      const early = index % 9 === 4 && position === 0 ? 90 * 60_000 : 0;
      shifts.push({
        id: `turno-demo-${day}-${position}`,
        conciergeId: concierges[(Math.floor(index / 2) + position) % concierges.length].id,
        startedAt: startedAt.toISOString(),
        endsAt: endsAt.toISOString(),
        endedAt: new Date(endsAt.getTime() - early).toISOString(),
      });
    });
  return shifts;
}

export const emptyPrivacy = () => ({
  contact: { controllerName: null, contactEmail: null } as PrivacyContact,
  reads: new Map<string, string>(),
});

export const demoPeople = (): Person[] =>
  demo.residents.map((resident) => ({
    id: resident.id,
    name: resident.name,
    email: resident.email,
    role: resident.role,
    active: true,
    committeeResponsible: resident.committeeResponsible ?? false,
    committeePosition: resident.committeePosition,
    directoryPhone: false,
    memberships: resident.unitId ? [{ unitId: resident.unitId, relation: resident.relation ?? "owner" }] : [],
  }));

export const demoVehicles = (): Vehicle[] =>
  (demo.vehicles ?? []).map((vehicle, i) => ({ id: `vehiculo-${i + 1}`, ...vehicle }));

/**
 * * Últimos ingresos ficticios para la sección Personal: la primera persona de algunos perfiles entró hace
 * * unas horas o días; conserjería y el encargado de eventos aún no, para ver "Nunca ha ingresado".
 */
const signInHoursAgo: Partial<Record<ResidentRole, number>> = { superadmin: 1, admin: 26, committee: 74 };

export const demoSignIns = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(signInHoursAgo).flatMap(([role, hours]) => {
      const person = demo.residents.find((resident) => resident.role === role);
      return person ? [[person.id, new Date(Date.now() - hours * 3_600_000).toISOString()]] : [];
    }),
  );

/**
 * * Notificaciones de ejemplo para la demo: cada perfil del panel "Demo" ve algunas al entrar, armadas con los
 * * datos ficticios (solicitudes, viviendas, estacionamientos), así lo que avisan existe. Unas leídas y otras no.
 */
export function demoNotifications(): StoredNotification[] {
  const now = Date.now();
  const hour = 3_600_000;
  const list: StoredNotification[] = [];
  const add = (personId: string, hoursAgo: number, read: boolean, data: NotificationData) => {
    const createdAt = new Date(now - hoursAgo * hour).toISOString();
    list.push({ ...data, id: `demo-aviso-${list.length + 1}`, personId, createdAt, readAt: read ? createdAt : null });
  };
  const byEmail = (email: string) => demo.residents.find((resident) => resident.email === email);
  const labelOf = (unitId?: string) => demo.units.find((unit) => unit.id === unitId)?.label ?? null;

  // * A quien reportó cada solicitud: su estado o la respuesta de la gestión.
  (demo.maintenance ?? []).forEach((request, i) => {
    const reporter = byEmail(request.reporterEmail);
    if (!reporter) return;
    const requestId = `mantencion-${i + 1}`;
    if (request.status === "open")
      add(reporter.id, 2 + i, false, {
        kind: "maintenance-reply",
        requestId,
        title: request.title,
        message: "Ya le avisamos al proveedor: pasa esta semana.",
      });
    else
      add(reporter.id, 5 + i, false, {
        kind: "maintenance-status",
        requestId,
        title: request.title,
        status: request.status,
        note: request.status === "resolved" ? "Quedó funcionando." : null,
      });
  });

  // * Las urgentes, a la administración.
  const urgent = (demo.maintenance ?? []).flatMap((request, i) =>
    request.priority === "urgent" ? [{ request, requestId: `mantencion-${i + 1}` }] : [],
  );
  const spot = config.parking.spots[config.parking.spots.length - 1];
  const tomorrow = Math.ceil(now / hour) * hour + 24 * hour;

  for (const person of demo.residents) {
    if (person.unitId) {
      if (spot)
        add(person.id, 3, false, {
          kind: "reservation-cancelled",
          spotId: spot.id,
          startsAt: new Date(tomorrow).toISOString(),
          endsAt: new Date(tomorrow + 2 * hour).toISOString(),
        });
      add(person.id, 50, true, {
        kind: "frequent-reviewed",
        unitLabel: labelOf(person.unitId) ?? "",
        visitorName: "Visita demo",
        approved: true,
        note: null,
      });
    }
    if (person.role === "admin") {
      const unit = demo.units[2];
      const neighbor = demo.residents.find((resident) => resident.unitId === demo.units[3]?.id);
      urgent.forEach(({ request, requestId }, i) =>
        add(person.id, 1 + i * 30, i > 0, {
          kind: "maintenance-urgent",
          requestId,
          title: request.title,
          unitLabel: request.scope === "unit" ? labelOf(request.unitId) : null,
        }),
      );
      // * Como alert_unclaimed_parcels(): las de demo.ts que ya pasaron el plazo.
      (demo.parcels ?? []).forEach((parcel, i) => {
        if (parcel.delivered || parcel.daysAgo < DEFAULT_PARCEL_SETTINGS.adminAlertDays) return;
        const recipient = demo.residents.find((resident) => resident.email === parcel.recipientEmail);
        add(person.id, 5, false, {
          kind: "parcel-unclaimed",
          parcelId: `encomienda-${i + 1}`,
          recipientName: recipient?.name ?? parcel.recipientName ?? "",
          unitLabel: labelOf(parcel.unitId) ?? "",
          days: parcel.daysAgo,
          letter: parcel.letter,
        });
      });
      if (unit)
        add(person.id, 4, false, { kind: "frequent-requested", unitLabel: unit.label, visitorName: "Visita demo" });
      if (neighbor)
        add(person.id, 26, true, {
          kind: "contact-change",
          personName: neighbor.name,
          unitLabel: labelOf(neighbor.unitId),
          change: "phone",
          value: "9 0000 0004",
        });
    }
  }
  return list;
}

/** Mascotas de demo.ts; la perdida la reportó el primer vecino de la casa (como el seed). */
export const demoPets = (): Store["pets"] => ({
  pets: (demo.pets ?? []).map(({ lostNote, ...pet }, i) => {
    const owner = demo.residents.find((resident) => resident.unitId === pet.unitId);
    const lost = lostNote !== undefined;
    return {
      ...pet,
      id: `mascota-${i + 1}`,
      photos: [],
      active: true,
      lostAt: lost ? new Date().toISOString() : undefined,
      lostNote: lost ? lostNote : undefined,
      lostContactName: lost && owner ? shortName(owner.name) : undefined,
      createdAt: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(),
    };
  }),
  photos: new Map(),
  muted: [],
  notices: [],
  removals: [],
  reports: [],
  reminders: [],
});

/** Avisos de demo.ts, publicados por el perfil que indican. Con `daysAgo`, la fecha es relativa a hoy. */
export const demoAnnouncements = (): Store["announcements"] => {
  const today = localDate(new Date(), config.timeZone);
  return {
    items: (demo.announcements ?? []).map(({ authorRole, daysAgo, eventInDays, visibleDays, ...item }, i) => ({
      ...item,
      id: `aviso-${i + 1}`,
      push: false,
      unitIds: item.unitIds ?? [],
      ...(eventInDays !== undefined && { eventOn: addDays(today, eventInDays) }),
      visibleUntil: addDays(today, visibleDays),
      authorRole,
      authorId: demo.residents.find((resident) => resident.role === authorRole)?.id,
      photos: [],
      publishedAt: new Date(Date.now() - daysAgo * 86_400_000 - (i + 1) * 1_800_000).toISOString(),
    })),
    photos: new Map(),
    documents: new Map(),
    reads: [],
    templates: demoTemplates(),
  };
};

/** Libro de demo.ts, anotado por la cuenta de conserjería; los reclamos respondidos, por la administración. */
export const demoLogbook = (): Store["logbook"] => {
  const authorId = demo.residents.find((resident) => resident.role === "concierge")?.id ?? null;
  return {
    entries: (demo.logbook ?? []).map(({ hoursAgo, response, closed, ...item }, i) => {
      const at = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
      const complaint = item.kind === "complaint";
      return {
        id: `libro-${i + 1}`,
        kind: item.kind,
        occurredAt: at,
        activity: item.activity,
        notes: item.notes ?? "",
        unitId: complaint ? (item.unitId ?? null) : null,
        status: complaint ? (closed ? "closed" : "open") : null,
        response: response ?? null,
        respondedAt: response ? at : null,
        responderRole: response ? "admin" : null,
        authorId,
        authorRole: "concierge",
        conciergeId: null,
        createdAt: at,
        editedAt: null,
        versions: [],
        photos: [],
      };
    }),
    photos: new Map(),
    phrases: (demo.logbookPhrases ?? []).map(({ text, notes = "" }, i) => ({ id: `frase-${i + 1}`, text, notes })),
  };
};

export const demoTemplates = (): AnnouncementTemplate[] =>
  (demo.announcementTemplates ?? []).map((template, i) => ({ ...template, id: `rapido-${i + 1}` }));

/** Encomiendas de demo.ts, con el destinatario buscado por su correo. */
export const demoParcels = (): Store["parcels"] => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000 - 3_600_000).toISOString();
  const byEmail = (email?: string) => demo.residents.find((resident) => resident.email === email);
  return {
    parcels: (demo.parcels ?? []).map(({ recipientEmail, recipientName, daysAgo: days, delivered, ...parcel }, i) => {
      const recipient = byEmail(recipientEmail);
      const pickup = recipient ?? demo.residents.find((resident) => resident.unitId === parcel.unitId);
      return {
        ...parcel,
        id: `encomienda-${i + 1}`,
        recipientId: recipient?.id,
        recipientName: recipient?.name ?? recipientName ?? "",
        forHolders: !recipient,
        important: parcel.letter,
        receivedAt: daysAgo(days),
        status: delivered ? "delivered" : "pending",
        ...(delivered && {
          deliveredAt: daysAgo(Math.max(days - 1, 0)),
          deliveredToId: pickup?.id,
          deliveredToName: pickup?.name,
        }),
      };
    }),
    photos: new Map(),
    expected: (demo.expectedParcels ?? []).map(({ personEmail, daysAhead, ...expected }, i) => ({
      ...expected,
      id: `esperada-${i + 1}`,
      personId: byEmail(personEmail)?.id ?? "",
      expectedOn: addDays(localDate(new Date(), config.timeZone), daysAhead),
    })),
    settings: DEFAULT_PARCEL_SETTINGS,
  };
};

/** Solicitudes de demo.ts, con quien reportó buscado por su correo. */
export const emptyMaintenance = (): Store["maintenance"] => ({
  requests: (demo.maintenance ?? []).map(({ reporterEmail, ...request }, i) => {
    const reporter = demo.residents.find((resident) => resident.email === reporterEmail);
    return {
      ...request,
      id: `mantencion-${i + 1}`,
      reporterId: reporter?.id,
      reporterName: reporter?.name,
      // * Una por día hacia atrás, para que el orden por fecha se vea.
      createdAt: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(),
      photos: [],
      updates: [],
      comments: [],
      supporters: [],
    };
  }),
  photos: new Map(),
});

/** Como el valor por defecto de la base. */
export const DEFAULT_FREQUENT_LIMIT = 10;

export const emptyWall = (): Store["wall"] => ({
  tags: [],
  posts: [],
  photos: new Map(),
  likes: new Set(),
  comments: [],
  upcoming: [],
});

export const demoUnits = () => demo.units.map((unit) => ({ ...unit }));

/** Las personas que trae el demo (no las que se crean en él): ya leyeron el aviso de privacidad. */
export const demoPersonIds = new Set(demoPeople().map((person) => person.id));

/** Modo demo: residente de una vivienda (hay uno por vivienda). */
export function demoResidentByUnit(unitId: string): Resident | undefined {
  return demo.residents.find((resident) => resident.unitId === unitId);
}

/** Modo demo: usuario de personal (sin vivienda) con ese perfil. */
export function demoStaffMember(role: Resident["role"]): Resident | undefined {
  return demo.residents.find((resident) => resident.role === role && !resident.unitId);
}

export function demoDefaultResident(): Resident {
  return demo.residents[0];
}
