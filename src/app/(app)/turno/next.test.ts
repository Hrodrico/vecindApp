import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONCIERGE_FINGERPRINT_HREF } from "@/lib/navigation";
import { PRIVACY_NOTICE_PATH, PRIVACY_NOTICE_VERSION } from "@/lib/privacy";

const roster = vi.hoisted(() => vi.fn());
const enabled = vi.hoisted(() => vi.fn());
vi.mock("@/lib/data", () => ({ getConciergeRoster: roster, getEnabledFeatures: enabled }));

import { afterPrivacyNotice, afterShiftStart } from "./next";

describe("a dónde sigue el conserje", () => {
  beforeEach(() => {
    enabled.mockResolvedValue({ conciergeFingerprint: true });
    roster.mockResolvedValue([
      { id: "nuevo", hasPasskey: false, privacyNoticeRead: null },
      { id: "antiguo", hasPasskey: false, privacyNoticeRead: "2020-01-01" },
      { id: "con-pin", hasPasskey: false, privacyNoticeRead: PRIVACY_NOTICE_VERSION },
      { id: "con-huella", hasPasskey: true, privacyNoticeRead: PRIVACY_NOTICE_VERSION },
    ]);
  });

  it("al aviso, si no leyó el vigente: en su primer turno, si cambió y en un reemplazo recién registrado", async () => {
    expect(await afterShiftStart("nuevo")).toBe(PRIVACY_NOTICE_PATH);
    expect(await afterShiftStart("antiguo")).toBe(PRIVACY_NOTICE_PATH);
    expect(await afterShiftStart()).toBe(PRIVACY_NOTICE_PATH);
  });

  it("a registrar su huella, si está encendida y no la tiene; si no, al inicio", async () => {
    expect(await afterShiftStart("con-pin")).toBe(CONCIERGE_FINGERPRINT_HREF);
    expect(await afterShiftStart("con-huella")).toBe("/");
    enabled.mockResolvedValue({ conciergeFingerprint: false });
    expect(await afterShiftStart("con-pin")).toBe("/");
    expect(await afterPrivacyNotice(false)).toBe("/");
  });
});
