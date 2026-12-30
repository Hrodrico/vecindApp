import { describe, expect, it } from "vitest";
import type { AppNotification } from "@/types/content";
import {
  bellLabel,
  filterNotifications,
  notificationView,
  parseNotification,
  parseNotificationFilter,
  unreadBadge,
  type NotificationContext,
} from "./app-notifications";

const context: NotificationContext = {
  spotLabel: (spotId) => `Estacionamiento ${spotId}`,
  rangeLabel: () => "mañana, 10:00 – 12:00",
  courierLabel: (courier, other) => other ?? courier,
  dateLabel: () => "10/12/2026",
  dayLabel: () => "lunes, 14 de diciembre",
  committeeCan: ["gestionar solicitudes", "ver el censo de mascotas"],
  hrefs: {
    maintenance: (id) => `/solicitudes/mantencion/${id}`,
    wallPost: (id) => `/muro/${id}`,
    pet: (id) => `/mascotas/${id}`,
    pets: "/mascotas",
    announcement: (id) => `/avisos/${id}`,
    logbook: (id) => `/libro/${id}`,
    parcel: (id) => `/encomiendas#encomienda-${id}`,
    frequentReview: "/administracion/visitas-frecuentes",
    frequentVisitors: "/visitas/frecuentes",
    visitors: "/visitas",
    parking: "/estacionamientos",
    parkingOccupancy: "/estacionamientos/ocupacion",
    profile: "/perfil",
    cloud: "/administracion#almacenamiento",
    concierges: "/administracion/conserjes",
    certificates: "/administracion/certificado",
    contactChange: null,
  },
};

const base = { createdAt: "2026-12-01T12:00:00.000Z", readAt: null };

describe("notificationView", () => {
  it("avisa que llegó la visita autorizada y lleva a Visitas", () => {
    const view = notificationView({ kind: "pass-arrived", visitorName: "Ana Soto", unitLabel: "Casa 4" }, context);
    expect(view.title).toContain("Llegó Ana Soto");
    expect(view.href).toBe("/visitas");
  });

  it("cuenta a la administración qué empresa viene, a dónde y cuándo", () => {
    const view = notificationView(
      {
        kind: "contractor-authorized",
        unitLabel: "Casa 4",
        company: "Aires Sur",
        visitorName: "Luis Rojas",
        visitOn: "2026-12-14",
      },
      context,
    );
    expect(view.title).toBe("Casa 4 autorizó a una empresa");
    expect(view.body).toBe("Aires Sur, a cargo de Luis Rojas. Viene el lunes, 14 de diciembre.");
  });

  it("cuenta el permiso por obra a la administración y su anulación, con el motivo, a la vivienda", () => {
    const requested = notificationView(
      {
        kind: "work-permit-requested",
        unitLabel: "Casa 4",
        spotId: "3",
        startsOn: "2026-12-14",
        endsOn: "2026-12-14",
      },
      context,
    );
    expect(requested.title).toBe("Casa 4 registró un permiso por obra");
    expect(requested.body).toContain("Estacionamiento 3, el lunes, 14 de diciembre.");
    expect(requested.href).toBe("/estacionamientos/ocupacion");
    const cancelled = notificationView(
      { kind: "work-permit-cancelled", spotId: "3", reason: "Llega un evento" },
      context,
    );
    expect(cancelled.body).toBe("Retira tu vehículo del Estacionamiento 3. Motivo: Llega un evento.");
    expect(cancelled.href).toBe("/estacionamientos");
  });

  it("avisa la encomienda al destinatario y deja de enlazar si no era para él", () => {
    const data = {
      parcelId: "e1",
      packages: 2,
      courier: "Tienda",
      courierOther: null,
      refrigerated: false,
      recipientName: null,
    };
    const arrived = notificationView({ kind: "parcel-arrived", ...data }, context);
    expect(arrived).toEqual({
      title: "Llegó una encomienda para ti",
      body: "2 paquetes de Tienda. Retírala en la conserjería.",
      href: "/encomiendas#encomienda-e1",
    });
    expect(notificationView({ kind: "parcel-arrived", ...data, recipientName: "Rosa Díaz" }, context).title).toBe(
      "Llegó una encomienda a nombre de Rosa Díaz",
    );
    expect(notificationView({ kind: "parcel-arrived", ...data, resolved: "not-yours" }, context)).toMatchObject({
      title: "Esta encomienda no era para ti",
      href: null,
    });
    expect(notificationView({ kind: "parcel-picked-up", ...data, pickedUpBy: "Karla Soto" }, context).title).toBe(
      "Karla Soto retiró tu encomienda",
    );
    expect(notificationView({ kind: "parcel-closed", ...data, reason: "returned", note: null }, context).body).toBe(
      "2 paquetes de Tienda. Se devolvió al repartidor.",
    );
    expect(
      notificationView({ kind: "parcel-reminder", ...data, receivedAt: "2026-12-10T12:00:00Z" }, context).body,
    ).toContain("Llegó el 10/12/2026.");
    expect(notificationView({ kind: "parcel-arrived", ...data, packages: 1, letter: true }, context)).toMatchObject({
      title: "Llegó una carta certificada para ti",
      body: "1 carta certificada de Tienda. Puede tener plazos: retírala pronto.",
    });
    expect(
      notificationView({ kind: "parcel-refused", ...data, packages: 1, note: "Pedido 1234" }, context),
    ).toMatchObject({
      title: "La conserjería no recibió tu encomienda",
      body: "1 paquete de Tienda. Pedido 1234. Como lo pediste.",
    });
  });

  it("avisa a la administración de la que nadie retira", () => {
    expect(
      notificationView(
        {
          kind: "parcel-unclaimed",
          parcelId: "e1",
          recipientName: "Ana María Soto Díaz",
          unitLabel: "Casa 4",
          days: 5,
          letter: false,
        },
        context,
      ),
    ).toMatchObject({ title: "Encomienda sin retirar hace 5 días", href: "/encomiendas#encomienda-e1" });
  });

  it("avisa la llegada de una visita frecuente", () => {
    expect(
      notificationView({ kind: "frequent-arrived", visitorName: "Marta Rojas", unitLabel: "Casa 4" }, context),
    ).toEqual({
      title: "Llegó Marta Rojas",
      body: "Visita frecuente de la Casa 4. La conserjería registró su ingreso.",
      href: "/visitas",
    });
  });

  it("arma el cambio de estado de una solicitud con su nota", () => {
    const view = notificationView(
      {
        kind: "maintenance-status",
        requestId: "r1",
        title: "Luminaria",
        status: "resolved",
        note: "Se cambió la ampolleta",
      },
      context,
    );
    expect(view.title).toMatch(/^Tu solicitud quedó /);
    expect(view.body).toBe('"Luminaria". Se cambió la ampolleta.');
    expect(view.href).toBe("/solicitudes/mantencion/r1");
  });

  it("no agrega texto vacío cuando no hay nota", () => {
    const view = notificationView(
      { kind: "maintenance-status", requestId: "r1", title: "Luminaria", status: "in_progress", note: null },
      context,
    );
    expect(view.body).toBe('"Luminaria".');
  });

  it("dice si la mantención urgente es de una vivienda o un espacio común", () => {
    const unit = notificationView(
      { kind: "maintenance-urgent", requestId: "r2", title: "Filtración", unitLabel: "Casa 7" },
      context,
    );
    const common = notificationView(
      { kind: "maintenance-urgent", requestId: "r2", title: "Filtración", unitLabel: null },
      context,
    );
    expect(unit.body).toBe("En la Casa 7.");
    expect(common.body).toBe("En un espacio común.");
  });

  it("usa el nombre del estacionamiento y el horario en una reserva cancelada", () => {
    const view = notificationView(
      {
        kind: "reservation-cancelled",
        spotId: "V1",
        startsAt: "2026-12-02T13:00:00.000Z",
        endsAt: "2026-12-02T15:00:00.000Z",
      },
      context,
    );
    expect(view.title).toBe("Te cancelaron una reserva");
    expect(view.body).toContain("Estacionamiento V1, mañana, 10:00 – 12:00");
    expect(view.href).toBe("/estacionamientos");
  });

  it("aprueba o rechaza una visita frecuente", () => {
    const approved = notificationView(
      { kind: "frequent-reviewed", unitLabel: "Casa 7", visitorName: "Ana Soto", approved: true, note: null },
      context,
    );
    const rejected = notificationView(
      {
        kind: "frequent-reviewed",
        unitLabel: "Casa 7",
        visitorName: "Ana Soto",
        approved: false,
        note: "Falta el RUT",
      },
      context,
    );
    expect(approved.title).toBe("Visita frecuente aprobada");
    expect(rejected.title).toBe("Visita frecuente rechazada");
    expect(rejected.body).toContain("Falta el RUT.");
  });

  it("muestra el nombre corto del autor de una publicación", () => {
    const view = notificationView(
      { kind: "wall-post", postId: "p1", title: "Navidad", authorName: "María José Pérez Soto" },
      context,
    );
    expect(view.title).toBe("Nuevo en el muro: Navidad");
    expect(view.body).not.toContain("Soto");
    expect(view.href).toBe("/muro/p1");
  });

  it("una mascota perdida lleva a su ficha, con la especie y la casa", () => {
    const view = notificationView(
      { kind: "pet-lost", petId: "m1", name: "Luna", species: "dog", unitLabel: "Casa 3" },
      context,
    );
    expect(view.title).toBe("Se perdió Luna");
    expect(view.body).toBe("Perro de la Casa 3. Toca para ver su foto y a quién avisar.");
    expect(view.href).toBe("/mascotas/m1");
  });

  it("cuando la mascota aparece, el aviso de perdida ya no enlaza a la ficha (el vecino ya no la ve)", () => {
    const view = notificationView(
      { kind: "pet-lost", petId: "m1", name: "Luna", species: "dog", unitLabel: "Casa 3", resolved: "found" },
      context,
    );
    expect(view.body).toBe("Perro de la Casa 3. Ya apareció.");
    expect(view.href).toBeNull();
  });

  it("avisa que la mascota apareció, sin enlace", () => {
    const view = notificationView(
      { kind: "pet-found", petId: "m1", name: "Luna", species: "dog", unitLabel: "Casa 3" },
      context,
    );
    expect(view.title).toBe("Apareció Luna");
    expect(view.body).toBe("Perro de la Casa 3. Ya está de vuelta.");
    expect(view.href).toBeNull();
  });

  it("un cambio de contacto no enlaza si el perfil no tiene dónde verlo", () => {
    const view = notificationView(
      { kind: "contact-change", personName: "Ana Soto", unitLabel: "Casa 7", change: "plate-added", value: "BBCC-12" },
      context,
    );
    expect(view.title).toBe("Ana Soto agregó una patente");
    expect(view.body).toBe("Casa 7: BBCC-12.");
    expect(view.href).toBeNull();
  });
});

describe("filtros", () => {
  const list: AppNotification[] = [
    { ...base, id: "1", kind: "wall-post", postId: "p1", title: "A", authorName: null },
    {
      ...base,
      id: "2",
      readAt: "2026-12-02T12:00:00.000Z",
      kind: "wall-post",
      postId: "p2",
      title: "B",
      authorName: null,
    },
  ];

  it("lee el filtro de la URL y usa Todas si no lo conoce", () => {
    expect(parseNotificationFilter("no-leidas")).toBe("unread");
    expect(parseNotificationFilter("leidas")).toBe("read");
    expect(parseNotificationFilter("otra")).toBe("all");
    expect(parseNotificationFilter(undefined)).toBe("all");
  });

  it("separa las leídas de las no leídas", () => {
    expect(filterNotifications(list, "unread").map((n) => n.id)).toEqual(["1"]);
    expect(filterNotifications(list, "read").map((n) => n.id)).toEqual(["2"]);
    expect(filterNotifications(list, "all")).toHaveLength(2);
  });
});

describe("campana", () => {
  it("muestra hasta 9 y luego 9+", () => {
    expect(unreadBadge(0)).toBeNull();
    expect(unreadBadge(3)).toBe("3");
    expect(unreadBadge(12)).toBe("9+");
  });

  it("dice cuántas hay sin leer en su nombre accesible", () => {
    expect(bellLabel(0)).toBe("Notificaciones");
    expect(bellLabel(2)).toBe("Notificaciones, 2 sin leer");
  });
});

describe("parseNotification", () => {
  it("lee una fila de la base", () => {
    const parsed = parseNotification({
      id: "n1",
      kind: "cloud-usage",
      data: { databasePercent: 81.5, photosPercent: 40 },
      created_at: "2026-12-01T12:00:00.000Z",
      read_at: null,
    });
    expect(parsed).toMatchObject({ id: "n1", kind: "cloud-usage", databasePercent: 81.5, readAt: null });
  });

  it("lee el aviso de un reemplazo en conserjería", () => {
    const parsed = parseNotification({
      id: "n2",
      kind: "concierge-pending",
      data: { name: "Pedro Rojas" },
      created_at: "2026-12-01T12:00:00.000Z",
      read_at: null,
    });
    expect(parsed && notificationView(parsed, context)).toMatchObject({
      title: "Reemplazo en conserjería: Pedro Rojas",
      href: "/administracion/conserjes",
    });
  });

  it("le dice a quien nombraron responsable del comité qué puede hacer hoy", () => {
    const responsible = { kind: "committee-responsible" } as const;
    expect(notificationView(responsible, context)).toEqual({
      title: "Eres responsable del comité",
      body: "Ahora puedes gestionar solicitudes y ver el censo de mascotas.",
      href: null,
    });
    expect(notificationView(responsible, { ...context, committeeCan: [] }).body).toBe(
      "La administración decide qué puedes hacer en la app.",
    );
  });

  it("lee los avisos y los reclamos del libro de novedades", () => {
    const row = { created_at: "2026-12-01T12:00:00.000Z", read_at: null };
    const announcement = parseNotification({
      ...row,
      id: "n3",
      kind: "announcement-alert",
      data: { announcementId: "a1", title: "Corte de agua", type: "service" },
    });
    expect(announcement && notificationView(announcement, context).href).toBe("/avisos/a1");
    const complaint = parseNotification({
      ...row,
      id: "n4",
      kind: "logbook-complaint",
      data: { entryId: "l1", activity: "Ruidos molestos", unitLabel: "Casa 4" },
    });
    expect(complaint && notificationView(complaint, context)).toEqual({
      title: "Reclamo en la caseta: Ruidos molestos",
      body: "Casa 4. Quedó en el libro de novedades.",
      href: "/libro/l1",
    });
  });

  it("lee el aviso de una mantención de la app", () => {
    const downtime = parseNotification({
      id: "n5",
      created_at: "2026-12-01T12:00:00.000Z",
      read_at: null,
      kind: "downtime-reminder",
      data: { downtimeId: "d1", startsAt: "x", endsAt: "y", reason: "Mejoras en Encomiendas" },
    });
    expect(downtime && notificationView(downtime, { ...context, rangeLabel: () => "Mañana, 22:00 – 23:00" })).toEqual({
      title: "Recordatorio: mantención programada",
      body: "Sin servicio mañana, 22:00 – 23:00. Mejoras en Encomiendas.",
      href: null,
    });
  });

  it("descarta un tipo desconocido o datos que no son un objeto", () => {
    const row = { id: "n1", created_at: "2026-12-01T12:00:00.000Z", read_at: null };
    expect(parseNotification({ ...row, kind: "otro", data: {} })).toBeNull();
    expect(parseNotification({ ...row, kind: "wall-post", data: null })).toBeNull();
  });
});
