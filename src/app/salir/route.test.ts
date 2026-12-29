import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONCIERGE_SHIFT_COOKIE } from "@/lib/concierges";
import { PUSH_DEVICE_COOKIE } from "@/lib/push";

const mocks = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  signOut: vi.fn(),
  endConciergeShift: vi.fn(),
  deletePushDevice: vi.fn(),
  getCurrentMember: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    has: (name: string) => mocks.jar.has(name),
    get: (name: string) => (mocks.jar.has(name) ? { value: mocks.jar.get(name) } : undefined),
    delete: (name: string) => mocks.jar.delete(name),
  }),
}));
vi.mock("@/lib/auth", () => ({ signOut: mocks.signOut }));
vi.mock("@/lib/data", () => ({
  deletePushDevice: mocks.deletePushDevice,
  endConciergeShift: mocks.endConciergeShift,
  getCurrentMember: mocks.getCurrentMember,
}));
vi.mock("@/lib/session", () => ({ ACTIVE_UNIT_COOKIE: "active_unit", LOGIN_PATH: "/ingresar", demoMode: false }));

import { POST } from "./route";

const request = (site?: string) =>
  new Request("https://comunidad.invalid/salir", { method: "POST", headers: site ? { "sec-fetch-site": site } : {} });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.jar.clear();
  mocks.getCurrentMember.mockResolvedValue({ resident: { role: "resident" } });
});

describe("POST /salir", () => {
  it("cierra la sesión, borra lo guardado en el navegador y va al ingreso", async () => {
    mocks.jar.set("active_unit", "u1");
    const response = await POST(request("same-origin"));
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/ingresar");
    expect(response.headers.get("clear-site-data")).toBe('"cache"');
    expect(mocks.jar.size).toBe(0);
  });

  it("la caseta entrega el turno y el equipo deja de recibir avisos, aunque eso falle", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getCurrentMember.mockResolvedValue({ resident: { role: "concierge" } });
    mocks.deletePushDevice.mockRejectedValue(new Error("sin red"));
    mocks.jar.set(CONCIERGE_SHIFT_COOKIE, "s1").set(PUSH_DEVICE_COOKIE, "d1");
    await POST(request());
    expect(mocks.endConciergeShift).toHaveBeenCalledOnce();
    expect(mocks.deletePushDevice).toHaveBeenCalledWith("d1");
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.jar.size).toBe(0);
  });

  it("otro sitio no puede cerrar la sesión", async () => {
    expect((await POST(request("cross-site"))).status).toBe(403);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});
