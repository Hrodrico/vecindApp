import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  expired: [] as { id: string; storage_path: string; thumb_path: string | null }[],
  orphans: [] as { bucket_id: string; name: string }[],
  removed: [] as string[],
  removeFails: undefined as string | undefined,
  readFails: false,
}));

vi.mock("@/lib/providers/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: async (name: string, args: { p_limit: number; p_ids: string[] }) => {
      if (fake.readFails) return { data: null, error: { message: "sin red" } };
      if (name === "expired_maintenance_photos") return { data: fake.expired.slice(0, args.p_limit), error: null };
      if (name === "orphan_photo_files") return { data: fake.orphans.slice(0, args.p_limit), error: null };
      fake.expired = fake.expired.filter((photo) => !args.p_ids.includes(photo.id));
      return { data: args.p_ids.length, error: null };
    },
    storage: {
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          if (fake.removeFails === bucket) return { data: null, error: { message: "sin red" } };
          fake.removed.push(...paths.map((path) => `${bucket}/${path}`));
          fake.orphans = fake.orphans.filter((file) => file.bucket_id !== bucket || !paths.includes(file.name));
          return { data: [], error: null };
        },
      }),
    },
  }),
}));

import { purgePhotoStorage } from "./photo-purge";

const expired = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `${i}`, storage_path: `${i}.webp`, thumb_path: null }));

beforeEach(() => {
  fake.expired = [];
  fake.orphans = [];
  fake.removed = [];
  fake.removeFails = undefined;
  fake.readFails = false;
});

describe("purgePhotoStorage", () => {
  it("sin nada vencido no borra nada", async () => {
    expect(await purgePhotoStorage()).toEqual({ deleted: 0, orphans: 0 });
    expect(fake.removed).toEqual([]);
  });

  it("borra la foto vencida con su miniatura y olvida su registro", async () => {
    fake.expired = [{ id: "1", storage_path: "a.webp", thumb_path: "a.thumb.webp" }];
    expect(await purgePhotoStorage()).toEqual({ deleted: 1, orphans: 0 });
    expect(fake.removed).toEqual(["maintenance/a.webp", "maintenance/a.thumb.webp"]);
    expect(fake.expired).toEqual([]);
  });

  it("sigue por lotes hasta terminar", async () => {
    fake.expired = expired(1001);
    expect((await purgePhotoStorage()).deleted).toBe(1001);
    expect(fake.expired).toEqual([]);
  });

  it("borra los archivos sin registro de cada bucket", async () => {
    fake.orphans = [
      { bucket_id: "wall", name: "a.webp" },
      { bucket_id: "pets", name: "b.webp" },
      { bucket_id: "wall", name: "c.webp" },
    ];
    expect(await purgePhotoStorage()).toEqual({ deleted: 0, orphans: 3 });
    expect(fake.removed.toSorted()).toEqual(["pets/b.webp", "wall/a.webp", "wall/c.webp"]);
  });

  it("si no puede borrar los archivos, conserva los registros para el mes siguiente y sigue con los huérfanos", async () => {
    fake.expired = expired(1);
    fake.orphans = [{ bucket_id: "wall", name: "a.webp" }];
    fake.removeFails = "maintenance";
    const result = await purgePhotoStorage();
    expect(result).toMatchObject({ deleted: 0, orphans: 1 });
    expect(result.error).toContain("No se pudieron borrar los archivos");
    expect(fake.expired).toHaveLength(1);
  });

  it("informa los dos errores si la base no responde", async () => {
    fake.readFails = true;
    const { error } = await purgePhotoStorage();
    expect(error).toContain("fotos vencidas");
    expect(error).toContain("archivos sin registro");
  });
});
