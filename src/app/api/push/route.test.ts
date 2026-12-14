import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendPush } = vi.hoisted(() => ({ sendPush: vi.fn(async () => ({ sent: 1, failed: 0 })) }));
vi.mock("@/lib/push-send", () => ({ sendPush }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => task() }));

import { POST } from "./route";

const id = "0b7c1f0e-5a3d-4a52-9d0f-1f2e3d4c5b6a";
const call = (body: unknown, token?: string) =>
  POST(
    new Request("https://demo.invalid/api/push", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => vi.stubEnv("PUSH_SECRET", "secreto"));
afterEach(() => {
  vi.unstubAllEnvs();
  sendPush.mockClear();
});

describe("POST /api/push", () => {
  it("con el secreto, envía las notificaciones recibidas", async () => {
    expect((await call({ ids: [id] }, "secreto")).status).toBe(202);
    expect(sendPush).toHaveBeenCalledWith([id]);
  });

  it("sin el secreto, o si no está configurado, no envía nada", async () => {
    expect((await call({ ids: [id] })).status).toBe(401);
    expect((await call({ ids: [id] }, "otro")).status).toBe(401);
    vi.stubEnv("PUSH_SECRET", "");
    expect((await call({ ids: [id] }, "undefined")).status).toBe(401);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("rechaza lo que no son notificaciones", async () => {
    expect((await call({ ids: ["1; drop"] }, "secreto")).status).toBe(400);
    expect((await call(null, "secreto")).status).toBe(400);
    expect(sendPush).not.toHaveBeenCalled();
  });
});
