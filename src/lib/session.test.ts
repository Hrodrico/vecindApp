import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONCIERGE_SHIFT_HREF } from "@/lib/navigation";
import { PRIVACY_NOTICE_PATH, PRIVACY_NOTICE_VERSION } from "@/lib/privacy";

const getCurrentMember = vi.hoisted(() => vi.fn());
const conciergeShift = vi.hoisted(() => vi.fn());
const enabled = vi.hoisted(() => vi.fn());
const skipped = vi.hoisted(() => vi.fn());
const secondFactorPending = vi.hoisted(() => vi.fn());

vi.mock("@/lib/data", () => ({
  getCurrentMember,
  getConciergeShift: conciergeShift,
  getEnabledFeatures: enabled,
  getDowntime: async () => null,
}));
vi.mock("@/lib/demo-mode", () => ({ demoMode: false }));
vi.mock("next/headers", () => ({ cookies: async () => ({ has: skipped, get: () => undefined }) }));
vi.mock("@/lib/auth", () => ({ secondFactorPending }));

import { SECOND_FACTOR_PATH, getSession, pathAfterSignIn } from "./session";

const member = (role: string, privacyNoticeRead: string | null) => ({
  resident: { role, privacyNoticeRead },
  units: [],
});

describe("pathAfterSignIn", () => {
  beforeEach(() => {
    secondFactorPending.mockResolvedValue(false);
    enabled.mockResolvedValue({ conciergeShift: true });
    conciergeShift.mockResolvedValue(null);
    skipped.mockReturnValue(false);
  });

  it("va directo al aviso de privacidad a quien no leyó el vigente", async () => {
    getCurrentMember.mockResolvedValue(member("resident", null));
    expect(await pathAfterSignIn()).toBe(PRIVACY_NOTICE_PATH);
  });

  it("va al inicio a quien ya lo leyó", async () => {
    getCurrentMember.mockResolvedValue(member("resident", PRIVACY_NOTICE_VERSION));
    expect(await pathAfterSignIn()).toBe("/");
  });

  it("lleva a la caseta directo al turno si nadie se identificó", async () => {
    getCurrentMember.mockResolvedValue(member("concierge", null));
    expect(await pathAfterSignIn()).toBe(CONCIERGE_SHIFT_HREF);
  });

  it("lleva a la caseta al inicio con el turno abierto, si siguió sin identificarse o si no se usa el turno", async () => {
    getCurrentMember.mockResolvedValue(member("concierge", null));
    conciergeShift.mockResolvedValue({ name: "Conserje", privacyNoticeRead: PRIVACY_NOTICE_VERSION });
    expect(await pathAfterSignIn()).toBe("/");
    conciergeShift.mockResolvedValue(null);
    skipped.mockReturnValue(true);
    expect(await pathAfterSignIn()).toBe("/");
    skipped.mockReturnValue(false);
    enabled.mockResolvedValue({ conciergeShift: false });
    expect(await pathAfterSignIn()).toBe("/");
  });

  it("lleva al aviso al conserje de turno que no leyó el vigente", async () => {
    getCurrentMember.mockResolvedValue(member("concierge", null));
    conciergeShift.mockResolvedValue({ name: "Conserje", privacyNoticeRead: null });
    expect(await pathAfterSignIn()).toBe(PRIVACY_NOTICE_PATH);
    conciergeShift.mockResolvedValue({ name: "Conserje", privacyNoticeRead: "2020-01-01" });
    expect(await pathAfterSignIn()).toBe(PRIVACY_NOTICE_PATH);
  });

  it("pide primero el código de la app de códigos", async () => {
    getCurrentMember.mockResolvedValue(null);
    secondFactorPending.mockResolvedValue(true);
    expect(await pathAfterSignIn()).toBe(SECOND_FACTOR_PATH);
  });
});

describe("getSession del dueño de una casa arrendada", () => {
  const signIn = (units: object[]) =>
    getCurrentMember.mockResolvedValue({
      resident: { id: "duena", role: "resident", privacyNoticeRead: PRIVACY_NOTICE_VERSION },
      units,
    });
  const rented = { id: "u1", label: "Casa 1", relation: "owner", rented: true };

  it("queda sin vivienda: no vive ahí", async () => {
    signIn([rented]);
    expect(await getSession()).toMatchObject({ resident: { absentOwner: true }, unit: null, units: [] });
  });

  it("si vive en otra casa, esa es la suya; el arrendatario conserva la que arrienda", async () => {
    signIn([rented, { id: "u2", label: "Casa 2", relation: "owner", rented: false }]);
    expect(await getSession()).toMatchObject({ resident: { absentOwner: false }, unit: { id: "u2" } });
    signIn([{ ...rented, relation: "tenant" }]);
    expect(await getSession()).toMatchObject({ resident: { absentOwner: false }, unit: { id: "u1" } });
  });
});
