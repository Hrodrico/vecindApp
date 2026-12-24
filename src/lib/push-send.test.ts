import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  keys: { publicKey: "publica", privateKey: "privada" } as { publicKey: string; privateKey: string } | null,
  rows: [] as Record<string, unknown>[],
  readFails: false,
  forgotten: [] as string[],
  send: vi.fn(),
  WebPushError: class extends Error {
    constructor(public statusCode: number) {
      super(`código ${statusCode}`);
    }
  },
}));

vi.mock("web-push", () => ({ sendNotification: fake.send, WebPushError: fake.WebPushError }));
vi.mock("@/lib/push-env", () => ({ pushKeys: () => fake.keys }));
vi.mock("@/lib/providers/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: async (name: string, args: { p_endpoints: string[] }) => {
      if (name === "push_deliveries")
        return fake.readFails ? { data: null, error: { message: "sin red" } } : { data: fake.rows, error: null };
      fake.forgotten.push(...args.p_endpoints);
      return { data: args.p_endpoints.length, error: null };
    },
  }),
}));

import { sendPush } from "./push-send";

const endpoint = (id: string) => `https://fcm.googleapis.com/fcm/send/${id}`;
const row = (id: string, extra: Record<string, unknown> = {}) => ({
  notification_id: id,
  kind: "parcel-arrived",
  letter: false,
  named: false,
  booth_term: "caseta",
  endpoint: endpoint(id),
  p256dh: "llave",
  auth: "secreto",
  ...extra,
});

let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
  fake.keys = { publicKey: "publica", privateKey: "privada" };
  fake.rows = [];
  fake.readFails = false;
  fake.forgotten = [];
  fake.send.mockReset().mockResolvedValue({});
});
afterEach(() => log.mockRestore());

describe("sendPush", () => {
  it("envía cada aviso a su dispositivo, sin decir qué llegó", async () => {
    fake.rows = [row("1"), row("2")];
    expect(await sendPush(["1", "2"])).toEqual({ sent: 2, failed: 0 });
    const [device, payload] = fake.send.mock.calls[0];
    expect(device).toEqual({ endpoint: endpoint("1"), keys: { p256dh: "llave", auth: "secreto" } });
    expect(JSON.parse(payload)).toMatchObject({ id: "1", title: "Llegó una encomienda para ti" });
  });

  it("sin claves o sin avisos no envía nada", async () => {
    fake.rows = [row("1")];
    expect(await sendPush([])).toEqual({ sent: 0, failed: 0 });
    fake.keys = null;
    expect(await sendPush(["1"])).toEqual({ sent: 0, failed: 0 });
    expect(fake.send).not.toHaveBeenCalled();
  });

  it("no llama a direcciones que no son de un servicio de avisos ni envía tipos desconocidos", async () => {
    fake.rows = [row("1", { endpoint: "https://interno.invalid/x" }), row("2", { kind: "otro" })];
    expect(await sendPush(["1", "2"])).toEqual({ sent: 0, failed: 0 });
    expect(fake.send).not.toHaveBeenCalled();
  });

  it("olvida el dispositivo que ya no existe (404 y 410), pero no el que falló por otra causa", async () => {
    fake.rows = [row("1"), row("2"), row("3"), row("4")];
    fake.send
      .mockRejectedValueOnce(new fake.WebPushError(404))
      .mockRejectedValueOnce(new fake.WebPushError(410))
      .mockRejectedValueOnce(new fake.WebPushError(500));
    expect(await sendPush(["1", "2", "3", "4"])).toEqual({ sent: 1, failed: 1 });
    expect(fake.forgotten).toEqual([endpoint("1"), endpoint("2")]);
    // ! El registro nunca lleva la dirección del dispositivo.
    expect(JSON.stringify(log.mock.calls)).not.toContain("fcm.googleapis.com");
  });

  it("si la base no responde, avisa con un error", async () => {
    fake.readFails = true;
    await expect(sendPush(["1"])).rejects.toThrow("No se pudieron leer los avisos al celular");
  });
});
