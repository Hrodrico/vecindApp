import { describe, expect, it } from "vitest";
import { cloudMeters, formatCloudBytes } from "./cloud-usage";

const limits = { databaseBytes: 500_000_000, storageBytes: 1_000_000_000 };

describe("cloudMeters", () => {
  it("compara las fotos y la base con su límite, las fotos primero", () => {
    const [photos, database] = cloudMeters(
      {
        databaseBytes: 50_000_000,
        wallBytes: 600_000_000,
        maintenanceBytes: 150_000_000,
        petsBytes: 30_000_000,
        parcelsBytes: 20_000_000,
        announcementsBytes: 0,
        logbookBytes: 0,
        conciergesBytes: 0,
      },
      limits,
    );
    expect(database).toMatchObject({ label: "Base de datos", percent: 10, warning: false });
    expect(photos).toMatchObject({ label: "Fotos", usedBytes: 800_000_000, percent: 80, warning: true });
    expect(photos.detail).toBe("Muro: 600 MB · Mantención: 150 MB · Mascotas: 30 MB · Encomiendas: 20 MB");
  });

  it("avisa desde el 80 %", () => {
    const [, database] = cloudMeters(
      {
        databaseBytes: 399_000_000,
        wallBytes: 0,
        maintenanceBytes: 0,
        petsBytes: 0,
        parcelsBytes: 0,
        announcementsBytes: 0,
        logbookBytes: 0,
        conciergesBytes: 0,
      },
      limits,
    );
    expect(database.warning).toBe(false);
  });
});

describe("formatCloudBytes", () => {
  it("usa KB, MB o GB con una cifra decimal", () => {
    expect(formatCloudBytes(12_345_678)).toBe("12,3 MB");
    expect(formatCloudBytes(1_200_000_000)).toBe("1,2 GB");
    expect(formatCloudBytes(512_000)).toBe("512 KB");
  });
});
