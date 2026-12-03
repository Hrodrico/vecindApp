import { describe, expect, it } from "vitest";
import { isContractedToggle, resolveToggles } from "./features";

const contracted = {
  modules: { parking: true, wall: true, visitors: true, community: true, maintenance: true },
  features: {
    communityDocuments: true,
    communityInfo: false,
    visitorsIdScan: true,
    maintenanceEmails: true,
    maintenanceSupport: true,
    residenceCertificate: true,
    requestsCommitteeCopy: true,
  },
};

describe("resolveToggles", () => {
  it("enciende lo contratado que nadie apagó", () => {
    expect(resolveToggles(contracted, [])).toEqual({
      modules: { parking: true, wall: true, visitors: true, community: true, maintenance: true },
      features: {
        communityDocuments: true,
        communityInfo: false,
        visitorsIdScan: true,
        maintenanceEmails: true,
        maintenanceSupport: true,
        residenceCertificate: true,
        requestsCommitteeCopy: true,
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
      communityDocuments: false,
      communityInfo: false,
      visitorsIdScan: true,
      maintenanceEmails: true,
      maintenanceSupport: true,
      residenceCertificate: true,
      requestsCommitteeCopy: true,
    });
    expect(resolveToggles(contracted, ["visitors"]).features.visitorsIdScan).toBe(false);
    expect(resolveToggles(contracted, ["maintenance"]).features).toMatchObject({
      maintenanceEmails: false,
      maintenanceSupport: false,
      residenceCertificate: false,
      requestsCommitteeCopy: false,
    });
  });

  it("una sección no contratada sigue apagada aunque nadie la apague", () => {
    expect(resolveToggles(contracted, []).features.communityInfo).toBe(false);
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
        { ...contracted, modules: { parking: true, wall: true, visitors: true, community: false, maintenance: false } },
        "communityDocuments",
      ),
    ).toBe(false);
    expect(isContractedToggle(contracted, "toString")).toBe(false);
  });
});
