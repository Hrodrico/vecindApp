import { beforeEach, describe, expect, it, vi } from "vitest";

/** Tareas del sistema en Supabase: qué función llama cada una y cómo traduce su respuesta y sus errores. */
const fake = vi.hoisted(() => ({
  calls: [] as [string, unknown][],
  response: { data: null, error: null } as { data: unknown; error: { message: string; code?: string } | null },
  removed: [] as string[],
}));

vi.mock("./admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: async (name: string, args: unknown) => {
      fake.calls.push([name, args]);
      return fake.response;
    },
    storage: {
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          fake.removed.push(...paths.map((path) => `${bucket}/${path}`));
          return { data: [], error: fake.response.error };
        },
      }),
    },
  }),
}));

import { supabaseSystem as system } from "./system";

const answer = (data: unknown) => (fake.response = { data, error: null });
const reject = (message: string, code?: string) => (fake.response = { data: null, error: { message, code } });

beforeEach(() => {
  fake.calls = [];
  fake.removed = [];
  answer(null);
});

describe("fotos", () => {
  it("lee las vencidas y las olvida", async () => {
    answer([{ id: "1", storage_path: "a.webp", thumb_path: null }]);
    expect(await system.getExpiredMaintenancePhotos(5)).toEqual([{ id: "1", path: "a.webp", thumbPath: null }]);
    answer(1);
    expect(await system.forgetMaintenancePhotos(["1"])).toBe(1);
    expect(fake.calls).toEqual([
      ["expired_maintenance_photos", { p_limit: 5 }],
      ["forget_maintenance_photos", { p_ids: ["1"] }],
    ]);
  });

  it("lee los archivos sin registro y los borra", async () => {
    answer([{ bucket_id: "wall", name: "a.webp" }]);
    expect(await system.getOrphanPhotoFiles(5)).toEqual([{ bucket: "wall", path: "a.webp" }]);
    expect(await system.files.remove("wall", ["a.webp"])).toEqual({ ok: true });
    expect(fake.removed).toEqual(["wall/a.webp"]);
    reject("sin red");
    expect(await system.files.remove("wall", ["a.webp"])).toEqual({ ok: false, message: "sin red" });
  });

  it("si la base falla, lanza su mensaje", async () => {
    reject("sin red");
    await expect(system.getExpiredMaintenancePhotos(5)).rejects.toThrow("sin red");
    await expect(system.getOrphanPhotoFiles(5)).rejects.toThrow("sin red");
    await expect(system.forgetMaintenancePhotos(["1"])).rejects.toThrow("sin red");
  });
});

describe("avisos al celular", () => {
  it("traduce cada envío y olvida dispositivos", async () => {
    const same = { kind: "parcel-arrived", letter: true, named: false, endpoint: "e", p256dh: "p", auth: "a" };
    answer([{ ...same, notification_id: "1", booth_term: "caseta" }]);
    expect(await system.getPushDeliveries(["1"])).toEqual([{ ...same, notificationId: "1", boothTerm: "caseta" }]);
    await system.forgetPushDevices(["e"]);
    expect(fake.calls.at(-1)).toEqual(["forget_push_subscriptions", { p_endpoints: ["e"] }]);
    reject("sin red");
    await expect(system.getPushDeliveries(["1"])).rejects.toThrow("sin red");
    await expect(system.forgetPushDevices(["e"])).rejects.toThrow("sin red");
  });
});

describe("huella del conserje", () => {
  const credential = { id: "c", publicKey: "k", signCount: 0, transports: ["hybrid"] };

  it("lee la solicitud del QR; un enlace que no es un id no existe", async () => {
    const request = {
      purpose: "verify",
      challenge: "x",
      conciergeId: "1",
      firstName: "Ana",
      name: "Ana D",
      status: "pending",
    };
    answer({ ...request, credential: { ...credential, transports: null } });
    expect(await system.getConciergePasskeyRequest("q")).toEqual({
      id: "q",
      ...request,
      credential: { ...credential, transports: [] },
    });
    answer(null);
    expect(await system.getConciergePasskeyRequest("q")).toBeNull();
    reject("no es uuid", "22P02");
    expect(await system.getConciergePasskeyRequest("q")).toBeNull();
    reject("sin red");
    await expect(system.getConciergePasskeyRequest("q")).rejects.toThrow("leer el QR de la huella: sin red");
  });

  it("explica los rechazos de la base", async () => {
    expect(await system.completeConciergePasskeyRegistration("q", credential)).toEqual({ ok: true });
    reject("duplicada", "23505");
    expect(await system.completeConciergePasskeyRegistration("q", credential)).toEqual({
      ok: false,
      message: "Esa huella ya está registrada para otro conserje.",
    });
    reject("Este QR venció.", "P0002");
    expect(await system.completeConciergePasskeyVerification("q", "c", 1)).toEqual({
      ok: false,
      message: "Este QR venció.",
    });
  });
});
