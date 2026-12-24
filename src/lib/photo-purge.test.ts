import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SystemTasks } from "@/lib/system-types";

const fake = vi.hoisted(() => ({
  expired: [] as { id: string; path: string; thumbPath: string | null }[],
  orphans: [] as { bucket: string; path: string }[],
  removed: [] as string[],
  removeFails: undefined as string | undefined,
  readFails: false,
}));

vi.mock("@/lib/provider", () => {
  const read = <T>(rows: T[], limit: number) => {
    if (fake.readFails) throw new Error("sin red");
    return rows.slice(0, limit);
  };
  const system: Partial<SystemTasks> = {
    files: {
      remove: async (bucket, paths) => {
        if (fake.removeFails === bucket) return { ok: false, message: "sin red" };
        fake.removed.push(...paths.map((path) => `${bucket}/${path}`));
        fake.orphans = fake.orphans.filter((file) => file.bucket !== bucket || !paths.includes(file.path));
        return { ok: true };
      },
    },
    getExpiredMaintenancePhotos: async (limit) => read(fake.expired, limit),
    getOrphanPhotoFiles: async (limit) => read(fake.orphans, limit),
    forgetMaintenancePhotos: async (ids) => {
      fake.expired = fake.expired.filter((photo) => !ids.includes(photo.id));
      return ids.length;
    },
  };
  return { provider: { system } };
});

import { purgePhotoStorage } from "./photo-purge";

const expired = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `${i}`, path: `${i}.webp`, thumbPath: null }));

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
    fake.expired = [{ id: "1", path: "a.webp", thumbPath: "a.thumb.webp" }];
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
      { bucket: "wall", path: "a.webp" },
      { bucket: "pets", path: "b.webp" },
      { bucket: "wall", path: "c.webp" },
    ];
    expect(await purgePhotoStorage()).toEqual({ deleted: 0, orphans: 3 });
    expect(fake.removed.toSorted()).toEqual(["pets/b.webp", "wall/a.webp", "wall/c.webp"]);
  });

  it("si no puede borrar los archivos, conserva los registros para el mes siguiente y sigue con los huérfanos", async () => {
    fake.expired = expired(1);
    fake.orphans = [{ bucket: "wall", path: "a.webp" }];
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
