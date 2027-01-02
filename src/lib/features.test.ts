import { describe, expect, it } from "vitest";
import { committeeFeatures } from "./roles";
import {
  contractedToggles,
  isContractedToggle,
  planKeys,
  isOptInToggle,
  resolveToggles,
  togglePermission,
  visibleModules,
} from "./features";

const contracted = {
  modules: {
    parking: true,
    wall: true,
    visitors: true,
    community: true,
    maintenance: true,
    pets: true,
    parcels: true,
    announcements: true,
    logbook: true,
    indicators: true,
  },
  features: {
    parkingPassCard: true,
    parkingWorkPermit: true,
    communityDocuments: true,
    communityInfo: false,
    communityCommitteeEdits: true,
    visitorsIdScan: true,
    visitorsFrequent: true,
    visitorsPass: true,
    maintenanceSupport: true,
    residenceCertificate: true,
    residenceCertificatePdf: true,
    requestsCommitteeCopy: true,
    committeeVehicles: true,
    contactChangeConcierge: true,
    loginPasskey: true,
    loginTotp: true,
    emailNotices: true,
    pushNotices: true,
    intercom: true,
    committeeModules: true,
    committeeWall: true,
    committeeMaintenance: true,
    committeePets: true,
    committeeAnnouncements: true,
    committeeLogbook: true,
    conciergeShift: true,
    conciergeFingerprint: true,
    conciergeOnDuty: true,
    conciergeCommitteeManage: true,
    conciergeWall: true,
    conciergeMaintenance: true,
  },
};

describe("resolveToggles", () => {
  it("enciende lo contratado que nadie apagó", () => {
    expect(resolveToggles(contracted, [])).toEqual({
      modules: {
        parking: true,
        wall: true,
        visitors: true,
        community: true,
        maintenance: true,
        pets: true,
        parcels: true,
        announcements: true,
        logbook: true,
        indicators: true,
      },
      features: {
        parkingPassCard: true,
        parkingWorkPermit: true,
        communityDocuments: true,
        communityInfo: false,
        communityCommitteeEdits: false,
        visitorsIdScan: true,
        visitorsFrequent: true,
        visitorsPass: true,
        maintenanceSupport: true,
        residenceCertificate: true,
        residenceCertificatePdf: false,
        requestsCommitteeCopy: true,
        committeeVehicles: false,
        contactChangeConcierge: false,
        loginPasskey: false,
        loginTotp: false,
        emailNotices: true,
        pushNotices: false,
        intercom: false,
        committeeModules: false,
        committeeWall: true,
        committeeMaintenance: true,
        committeePets: true,
        committeeAnnouncements: false,
        committeeLogbook: false,
        conciergeShift: false,
        conciergeFingerprint: false,
        conciergeOnDuty: false,
        conciergeCommitteeManage: false,
        conciergeWall: false,
        conciergeMaintenance: false,
      },
    });
  });

  it("apaga una sección sin tocar su módulo", () => {
    const { modules, features } = resolveToggles(contracted, ["communityDocuments"]);
    expect(modules.community).toBe(true);
    expect(features.communityDocuments).toBe(false);
  });

  it("apagar el módulo apaga sus secciones", () => {
    expect(resolveToggles(contracted, ["community"]).features).toEqual({
      parkingPassCard: true,
      parkingWorkPermit: true,
      communityDocuments: false,
      communityInfo: false,
      communityCommitteeEdits: false,
      visitorsIdScan: true,
      visitorsFrequent: true,
      visitorsPass: true,
      maintenanceSupport: true,
      residenceCertificate: true,
      residenceCertificatePdf: false,
      requestsCommitteeCopy: true,
      committeeVehicles: false,
      contactChangeConcierge: false,
      loginPasskey: false,
      loginTotp: false,
      emailNotices: true,
      pushNotices: false,
      intercom: false,
      committeeModules: false,
      committeeWall: true,
      committeeMaintenance: true,
      committeePets: true,
      committeeAnnouncements: false,
      committeeLogbook: false,
      conciergeShift: false,
      conciergeFingerprint: false,
      conciergeOnDuty: false,
      conciergeCommitteeManage: false,
      conciergeWall: false,
      conciergeMaintenance: false,
    });
    expect(resolveToggles(contracted, ["visitors"]).features.visitorsIdScan).toBe(false);
    expect(resolveToggles(contracted, ["maintenance"]).features).toMatchObject({
      maintenanceSupport: false,
      residenceCertificate: false,
      requestsCommitteeCopy: false,
    });
  });

  it("una sección no contratada sigue apagada aunque nadie la apague", () => {
    expect(resolveToggles(contracted, []).features.communityInfo).toBe(false);
  });
});

describe("secciones que parten apagadas", () => {
  it("siguen apagadas hasta que alguien las enciende", () => {
    expect(isOptInToggle("communityCommitteeEdits")).toBe(true);
    expect(isOptInToggle("communityDocuments")).toBe(false);
    expect(resolveToggles(contracted, []).features.communityCommitteeEdits).toBe(false);
    expect(resolveToggles(contracted, [], ["communityCommitteeEdits"]).features.communityCommitteeEdits).toBe(true);
  });

  it("avisar a conserjería parte apagado y lo enciende solo la administración", () => {
    expect(isOptInToggle("contactChangeConcierge")).toBe(true);
    expect(resolveToggles(contracted, []).features.contactChangeConcierge).toBe(false);
    expect(resolveToggles(contracted, [], ["contactChangeConcierge"]).features.contactChangeConcierge).toBe(true);
    expect(togglePermission("contactChangeConcierge")).toBe("residents:manage");
  });

  it("el ingreso seguro y los avisos al celular parten apagados y los enciende solo el super administrador", () => {
    for (const key of ["loginPasskey", "loginTotp", "pushNotices"] as const) {
      expect(isOptInToggle(key)).toBe(true);
      expect(resolveToggles(contracted, []).features[key]).toBe(false);
      expect(resolveToggles(contracted, [], [key]).features[key]).toBe(true);
      expect(togglePermission(key)).toBe("security:manage");
    }
  });

  it("el conserje de turno parte apagado y lo encienden la administración y el super administrador", () => {
    for (const key of ["conciergeShift", "conciergeCommitteeManage"] as const) {
      expect(isOptInToggle(key)).toBe(true);
      expect(resolveToggles(contracted, []).features[key]).toBe(false);
      expect(resolveToggles(contracted, [], [key]).features[key]).toBe(true);
    }
    expect(togglePermission("conciergeShift")).toBe("residents:manage");
    expect(togglePermission("conciergeCommitteeManage")).toBe("committee:manage");
  });

  it("la huella de cada conserje necesita el conserje de turno, y recuerda su estado", () => {
    expect(isOptInToggle("conciergeFingerprint")).toBe(true);
    expect(togglePermission("conciergeFingerprint")).toBe("residents:manage");
    expect(resolveToggles(contracted, [], ["conciergeFingerprint"]).features.conciergeFingerprint).toBe(false);
    expect(
      resolveToggles(contracted, [], ["conciergeShift", "conciergeFingerprint"]).features.conciergeFingerprint,
    ).toBe(true);
    expect(isContractedToggle(contracted, "conciergeFingerprint")).toBe(true);
    expect(
      isContractedToggle(
        { ...contracted, features: { ...contracted.features, conciergeShift: false } },
        "conciergeFingerprint",
      ),
    ).toBe(false);
  });

  it("se apagan con su módulo aunque estén encendidas", () => {
    expect(
      resolveToggles(contracted, ["community"], ["communityCommitteeEdits"]).features.communityCommitteeEdits,
    ).toBe(false);
  });

  it("no se encienden si no están contratadas", () => {
    const notContracted = { ...contracted, features: { ...contracted.features, communityCommitteeEdits: false } };
    expect(resolveToggles(notContracted, [], ["communityCommitteeEdits"]).features.communityCommitteeEdits).toBe(false);
  });
});

describe("secciones sin módulo", () => {
  it("no se apagan con ningún módulo y parten apagadas", () => {
    const allOff = ["parking", "wall", "visitors", "community", "maintenance", "pets"];
    expect(resolveToggles(contracted, allOff, ["committeeVehicles"]).features.committeeVehicles).toBe(true);
    expect(resolveToggles(contracted, []).features.committeeVehicles).toBe(false);
    expect(isContractedToggle(contracted, "committeeVehicles")).toBe(true);
  });
});

describe("togglePermission", () => {
  it("lo que da permisos al comité lo decide la administración; lo demás, la gestión", () => {
    for (const key of committeeFeatures) expect(togglePermission(key)).toBe("committee:manage");
    expect(togglePermission("parking")).toBe("modules:manage");
    expect(togglePermission("requestsCommitteeCopy")).toBe("modules:manage");
  });
});

describe("contractedToggles", () => {
  it("sin plan guardado o con todo contratado, vale lo de la config", () => {
    expect(contractedToggles(contracted, undefined)).toEqual(contracted);
    expect(contractedToggles(contracted, planKeys)).toEqual(contracted);
  });

  it("lo que queda fuera del plan no existe para nadie, con sus secciones", () => {
    const plan = planKeys.filter((key) => key !== "wall" && key !== "visitorsIdScan");
    const result = contractedToggles(contracted, plan);
    expect(isContractedToggle(result, "wall")).toBe(false);
    expect(isContractedToggle(result, "conciergeWall")).toBe(false);
    expect(isContractedToggle(result, "visitorsIdScan")).toBe(false);
    expect(isContractedToggle(result, "visitorsFrequent")).toBe(true);
    expect(resolveToggles(result, []).modules.wall).toBe(false);
  });

  it("el plan no agrega lo que la config no ofrece", () => {
    const config = { ...contracted, modules: { ...contracted.modules, pets: false } };
    expect(contractedToggles(config, planKeys).modules.pets).toBe(false);
  });
});

describe("isContractedToggle", () => {
  it("acepta módulos y secciones contratados", () => {
    expect(isContractedToggle(contracted, "parking")).toBe(true);
    expect(isContractedToggle(contracted, "communityDocuments")).toBe(true);
  });

  it("rechaza lo no contratado, lo que depende de un módulo no contratado y claves desconocidas", () => {
    expect(isContractedToggle(contracted, "communityInfo")).toBe(false);
    expect(
      isContractedToggle(
        {
          ...contracted,
          modules: {
            parking: true,
            wall: true,
            visitors: true,
            community: false,
            maintenance: false,
            pets: false,
            parcels: false,
            announcements: false,
            logbook: false,
            indicators: false,
          },
        },
        "communityDocuments",
      ),
    ).toBe(false);
    expect(isContractedToggle(contracted, "toString")).toBe(false);
  });
});

describe("visibleModules", () => {
  const all = resolveToggles(contracted, []);

  it("la caseta no ve el muro ni las solicitudes hasta que la administración lo enciende", () => {
    expect(isOptInToggle("conciergeWall")).toBe(true);
    expect(isOptInToggle("conciergeMaintenance")).toBe(true);
    expect(togglePermission("conciergeWall")).toBe("residents:manage");
    expect(visibleModules({ role: "concierge" }, all)).toEqual({
      parking: true,
      wall: false,
      visitors: true,
      community: true,
      maintenance: false,
      // * El censo de mascotas sí le sirve a la caseta (ej: una mascota perdida o que se escapó).
      pets: true,
      parcels: true,
      announcements: true,
      logbook: true,
      // * Los indicadores no le sirven a la caseta: no los ve nunca.
      indicators: false,
    });
    const on = resolveToggles(contracted, [], ["conciergeWall", "conciergeMaintenance"]);
    expect(visibleModules({ role: "concierge" }, on)).toMatchObject({
      wall: true,
      maintenance: true,
      pets: true,
      parcels: true,
      announcements: true,
    });
  });

  it("al resto le muestra los módulos encendidos", () => {
    for (const role of ["admin", "superadmin"] as const) expect(visibleModules({ role }, all)).toEqual(all.modules);
  });

  it("el libro de novedades lo ven la caseta, la administración y el comité habilitado; los vecinos nunca", () => {
    for (const role of ["resident", "events", "committee"] as const) {
      expect(visibleModules({ role }, all)).toEqual({ ...all.modules, logbook: false });
    }
    expect(visibleModules({ role: "committee", committeeGrants: ["committeeLogbook"] }, all).logbook).toBe(true);
    const off = resolveToggles(contracted, ["logbook"]);
    expect(visibleModules({ role: "admin" }, off).logbook).toBe(false);
  });

  it("apagar el módulo lo apaga también para la caseta", () => {
    const off = resolveToggles(contracted, ["wall"], ["conciergeWall"]);
    expect(visibleModules({ role: "concierge" }, off).wall).toBe(false);
  });

  it("el dueño que arrendó su casa ve solo lo de toda la comunidad", () => {
    const visible = (actor: Parameters<typeof visibleModules>[0]) =>
      Object.entries(visibleModules(actor, all)).flatMap(([key, on]) => (on ? [key] : []));
    const community = ["announcements", "community", "wall"];
    expect(visible({ role: "resident", absentOwner: true }).toSorted()).toEqual(community);
    // * El comité suma lo de su cargo.
    expect(
      visible({ role: "committee", absentOwner: true, committeeGrants: ["committeeMaintenance"] }).toSorted(),
    ).toEqual([...community, "indicators", "maintenance"].toSorted());
    expect(visibleModules({ role: "superadmin", absentOwner: true }, all)).toEqual(all.modules);
  });
});
