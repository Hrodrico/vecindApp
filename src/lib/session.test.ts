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
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ has: skipped }) }));
vi.mock("@/lib/auth", () => ({ secondFactorPending }));

import { SECOND_FACTOR_PATH, pathAfterSignIn } from "./session";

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
