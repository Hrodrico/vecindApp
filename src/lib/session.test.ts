import { beforeEach, describe, expect, it, vi } from "vitest";
import { PRIVACY_NOTICE_PATH, PRIVACY_NOTICE_VERSION } from "@/lib/privacy";

const getCurrentMember = vi.hoisted(() => vi.fn());
const secondFactorPending = vi.hoisted(() => vi.fn());

vi.mock("@/lib/data", () => ({ getCurrentMember }));
vi.mock("@/lib/auth", () => ({ secondFactorPending }));

import { SECOND_FACTOR_PATH, pathAfterSignIn } from "./session";

const member = (role: string, privacyNoticeRead: string | null) => ({
  resident: { role, privacyNoticeRead },
  units: [],
});

describe("pathAfterSignIn", () => {
  beforeEach(() => secondFactorPending.mockResolvedValue(false));

  it("va directo al aviso de privacidad a quien no leyó el vigente", async () => {
    getCurrentMember.mockResolvedValue(member("resident", null));
    expect(await pathAfterSignIn()).toBe(PRIVACY_NOTICE_PATH);
  });

  it("va al inicio a quien ya lo leyó y a la caseta, que no lo lee", async () => {
    getCurrentMember.mockResolvedValue(member("resident", PRIVACY_NOTICE_VERSION));
    expect(await pathAfterSignIn()).toBe("/");
    getCurrentMember.mockResolvedValue(member("concierge", null));
    expect(await pathAfterSignIn()).toBe("/");
  });

  it("pide primero el código de la app de códigos", async () => {
    getCurrentMember.mockResolvedValue(null);
    secondFactorPending.mockResolvedValue(true);
    expect(await pathAfterSignIn()).toBe(SECOND_FACTOR_PATH);
  });
});
