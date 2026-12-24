import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * * Archivos de fotos del almacén en Supabase, con un cliente falso: sin su fila, un archivo queda huérfano en el
 * * bucket, así que subir, borrar y fallar a medio camino deben dejar todo en orden.
 */
type Result = { data?: unknown; error?: { message: string; code?: string } | null };

const fake = vi.hoisted(() => ({
  files: new Map<string, Uint8Array>(),
  /** Rutas subidas o borradas, en orden. */
  log: [] as string[],
  uploadError: undefined as ((path: string) => boolean) | undefined,
  removeError: false,
  /** Respuesta de la base para la próxima consulta o función. */
  row: { data: null, error: null } as Result,
}));

vi.mock("@/lib/supabase/server", () => {
  const storage = {
    from: (bucket: string) => ({
      upload: async (path: string, bytes: Uint8Array) => {
        if (fake.uploadError?.(path)) return { data: null, error: { message: "sin espacio" } };
        fake.files.set(`${bucket}/${path}`, bytes);
        fake.log.push(`sube ${bucket}`);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        if (fake.removeError) return { data: null, error: { message: "sin red" } };
        for (const path of paths) fake.files.delete(`${bucket}/${path}`);
        fake.log.push(`borra ${bucket} ${paths.length}`);
        return { data: [], error: null };
      },
      download: async (path: string) => {
        const bytes = fake.files.get(`${bucket}/${path}`);
        return bytes
          ? { data: { arrayBuffer: async () => bytes.slice().buffer }, error: null }
          : { data: null, error: { message: "no existe" } };
      },
    }),
  };
  // * Una consulta: cualquier filtro devuelve la misma y al esperarla entrega la respuesta preparada.
  const query = (): unknown =>
    new Proxy(
      {},
      {
        get: (_, key) =>
          key === "then" ? (resolve: (value: Result) => void) => resolve({ error: null, ...fake.row }) : () => query(),
      },
    );
  return { createSupabaseClient: async () => ({ storage, from: () => query(), rpc: () => query() }) };
});

import { supabaseStore as store } from "./supabase";

const photo = {
  type: "image/webp" as const,
  bytes: new Uint8Array([1, 2, 3]),
  width: 10,
  height: 10,
  sortOrder: 0,
  thumb: { type: "image/webp" as const, bytes: new Uint8Array([4]), width: 5, height: 5 },
};
const stored = { storage_path: "c/p/a.webp", thumb_path: "c/p/a.thumb.webp" };

beforeEach(() => {
  fake.files.clear();
  fake.log.length = 0;
  fake.uploadError = undefined;
  fake.removeError = false;
  fake.row = { data: null, error: null };
});

describe("subir una foto", () => {
  it("guarda la foto y su miniatura en la carpeta de la comunidad y de la ficha", async () => {
    expect(await store.addPetPhoto("mascota-1", photo)).toEqual({ ok: true });
    const paths = [...fake.files.keys()].toSorted();
    expect(paths).toHaveLength(2);
    expect(paths[0]).toMatch(/^pets\/[\w-]+\/mascota-1\/[0-9a-f-]{36}\.thumb\.webp$/);
    expect(paths[1]).toBe(paths[0].replace(".thumb", ""));
  });

  it("si falla la foto, no queda nada", async () => {
    fake.uploadError = () => true;
    expect((await store.addPetPhoto("mascota-1", photo)).ok).toBe(false);
    expect(fake.files.size).toBe(0);
  });

  it("si falla la miniatura, borra la foto ya subida", async () => {
    fake.uploadError = (path) => path.includes(".thumb.");
    expect((await store.addPetPhoto("mascota-1", photo)).ok).toBe(false);
    expect(fake.log).toEqual(["sube pets", "borra pets 1"]);
    expect(fake.files.size).toBe(0);
  });

  it("si la base no guarda la fila, borra ambos archivos", async () => {
    fake.row = { error: { message: "rechazada" } };
    expect((await store.addPetPhoto("mascota-1", photo)).ok).toBe(false);
    expect(fake.log.at(-1)).toBe("borra pets 2");
    expect(fake.files.size).toBe(0);
  });

  it("si la base rechaza el PDF de un aviso, borra el archivo", async () => {
    fake.row = { error: { message: "No puedes editar este aviso.", code: "42501" } };
    const result = await store.setAnnouncementDocument("aviso-1", { name: "acta.pdf", bytes: new Uint8Array([1]) });
    expect(result).toEqual({ ok: false, message: "No puedes editar este aviso." });
    expect(fake.log).toEqual(["sube announcements", "borra announcements 1"]);
    expect(fake.files.size).toBe(0);
  });
});

describe("ver una foto", () => {
  beforeEach(() => {
    fake.files.set("pets/c/p/a.webp", new Uint8Array([1, 2, 3]));
    fake.files.set("pets/c/p/a.thumb.webp", new Uint8Array([4]));
  });

  it("entrega la foto o su miniatura", async () => {
    fake.row = { data: stored };
    expect(await store.getPetPhoto("foto-1")).toEqual({ bytes: new Uint8Array([1, 2, 3]), type: "image/webp" });
    expect((await store.getPetPhoto("foto-1", true))?.bytes).toEqual(new Uint8Array([4]));
  });

  it("sin miniatura (fotos antiguas), entrega la principal", async () => {
    fake.row = { data: { ...stored, thumb_path: null } };
    expect((await store.getPetPhoto("foto-1", true))?.bytes).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("si la fila no se puede leer o el archivo ya no está, no entrega nada", async () => {
    expect(await store.getPetPhoto("foto-1")).toBeNull();
    fake.files.clear();
    fake.row = { data: stored };
    expect(await store.getPetPhoto("foto-1")).toBeNull();
  });
});

describe("quitar una foto", () => {
  beforeEach(() => {
    fake.files.set("pets/c/p/a.webp", new Uint8Array([1]));
    fake.files.set("pets/c/p/a.thumb.webp", new Uint8Array([2]));
  });

  it("borra la foto y su miniatura", async () => {
    fake.row = { data: [stored] };
    expect(await store.deletePetPhoto("mascota-1", "foto-1")).toEqual({ ok: true });
    expect(fake.files.size).toBe(0);
  });

  it("si la base no la deja quitar, el archivo sigue", async () => {
    fake.row = { data: [] };
    expect((await store.deletePetPhoto("mascota-1", "foto-1")).ok).toBe(false);
    expect(fake.files.size).toBe(2);
  });

  it("si el archivo no se puede borrar, igual queda quitada (lo barre el cron)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fake.row = { data: [stored] };
    fake.removeError = true;
    expect(await store.deletePetPhoto("mascota-1", "foto-1")).toEqual({ ok: true });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
