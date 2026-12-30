import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePlate } from "@/lib/plate";
import { isStaff, requiresUnit, roles } from "@/lib/roles";
import { sites } from "./index";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG 2.x entre dos colores hex. */
function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const mix = (over: string, under: string, amount: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(parseInt(over.slice(i, i + 2), 16) * amount + parseInt(under.slice(i, i + 2), 16) * (1 - amount)),
    )
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;

const duplicates = (values: string[]) => values.filter((v, i) => values.indexOf(v) !== i);

describe.each(Object.entries(sites))("condominio %s", (_, { config, demo }) => {
  describe("config", () => {
    it("tiene una URL absoluta sin / final", () => {
      expect(config.url).toMatch(/^https?:\/\/[^/]+(\/.*[^/])?$/);
    });

    it("usa una zona horaria IANA válida", () => {
      expect(() => new Intl.DateTimeFormat("es", { timeZone: config.timeZone })).not.toThrow();
    });

    it("tiene un nombre corto que cabe en el header móvil", () => {
      expect(config.shortName.trim()).not.toBe("");
      expect(config.shortName.length).toBeLessThanOrEqual(20);
    });

    it("los avisos caben en el espacio y en el límite de una petición", () => {
      expect(config.announcements.maxPhotos).toBeGreaterThanOrEqual(1);
      expect(config.announcements.maxPhotos).toBeLessThanOrEqual(3);
      // * `serverActions.bodySizeLimit` es 3 MB y el bucket acepta hasta 2,5 MB.
      expect(config.announcements.maxDocumentBytes).toBeLessThanOrEqual(2_500_000);
    });

    it("define todos los colores del tema en hex de 6 dígitos", () => {
      for (const color of [...Object.values(config.theme), ...Object.values(config.themeDark ?? {})]) {
        expect(color).toMatch(HEX_COLOR);
      }
    });

    it.each([
      ["foreground", "background"],
      ["foreground", "surface"],
      ["muted", "background"],
      ["muted", "surface"],
      ["primary", "background"],
      ["primaryForeground", "primary"],
      ["accentForeground", "accent"],
      ["dangerForeground", "danger"],
      ["successForeground", "success"],
      ["accessibleForeground", "accessible"],
      ["warningForeground", "warning"],
      ["accentText", "background"],
      ["accentText", "surface"],
      ["danger", "background"],
      ["danger", "surface"],
    ] as const)("contraste %s sobre %s >= 4.5 (WCAG AA)", (text, bg) => {
      expect(contrast(config.theme[text], config.theme[bg])).toBeGreaterThanOrEqual(4.5);
      if (config.themeDark) {
        expect(contrast(config.themeDark[text], config.themeDark[bg]), "modo oscuro").toBeGreaterThanOrEqual(4.5);
      }
    });

    // * `border-control` de globals.css: `muted` al 80 % sobre el fondo.
    it.each(["background", "surface"] as const)(
      "el borde de los campos se distingue sobre %s: 3:1 (WCAG 1.4.11)",
      (bg) => {
        for (const theme of [config.theme, config.themeDark]) {
          if (!theme) continue;
          // * Un campo tiene el color del fondo, también dentro de un panel: su borde se mezcla con el fondo.
          expect(contrast(mix(theme.muted, theme.background, 0.8), theme[bg])).toBeGreaterThanOrEqual(3);
        }
      },
    );

    it("los logos configurados existen en public/", () => {
      for (const logo of [
        config.branding.logo,
        config.branding.logoDark,
        config.branding.mark,
        config.branding.cover,
      ]) {
        if (logo?.startsWith("/")) expect(existsSync(join(process.cwd(), "public", logo)), logo).toBe(true);
      }
    });
  });

  describe("estacionamientos", () => {
    const { spots } = config.parking;
    // * Las reglas reales viven en la base (con sus propias restricciones); aquí se validan las del demo y el seed.
    const rules = demo.parkingRules;

    it("no repite ids de estacionamientos", () => {
      expect(duplicates(spots.map((spot) => spot.id))).toEqual([]);
    });

    it("usa reglas positivas y enteras", () => {
      for (const value of [rules.maxHours, rules.maxActivePerUnit, rules.bookingWindowDays, rules.slotMinutes]) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThan(0);
      }
    });

    it("limita las fotos del muro dentro del tope del bucket (2 MB)", () => {
      const { maxPhotosPerPost, maxPhotoDimension, maxPhotoBytes, photoQuality, excerptLength } = config.wall;
      for (const value of [maxPhotosPerPost, maxPhotoDimension, maxPhotoBytes, excerptLength]) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThan(0);
      }
      expect(maxPhotoBytes).toBeLessThanOrEqual(2_097_152);
      expect(photoQuality).toBeGreaterThan(0);
      expect(photoQuality).toBeLessThanOrEqual(1);
      // * La miniatura es más chica y más liviana que la foto.
      expect(config.wall.thumbDimension).toBeLessThan(maxPhotoDimension);
      expect(config.wall.thumbMaxBytes).toBeLessThan(maxPhotoBytes);
      expect(config.maintenance.thumbDimension).toBeLessThan(config.maintenance.maxPhotoDimension);
      expect(config.maintenance.thumbMaxBytes).toBeLessThan(config.maintenance.maxPhotoBytes);
    });

    it("tiene cargos del comité sin repetir, con el formato que acepta la base", () => {
      const ids = config.committee.positions.map((position) => position.id);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      // * people.committee_position guarda el id.
      for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]{0,39}$/);
      // * El nombre neutro y cada forma, escritos: es lo que sale en el directorio.
      for (const position of config.committee.positions) {
        expect(position.label.trim()).not.toBe("");
        if (position.forms) for (const label of Object.values(position.forms)) expect(label.trim()).not.toBe("");
      }
      for (const resident of demo.residents.filter((r) => r.committeePosition))
        expect(ids).toContain(resident.committeePosition);
    });

    it("tiene empresas de despacho sin repetir, fotos livianas y encomiendas demo coherentes", () => {
      const { couriers, maxPhotoDimension, maxPhotoBytes, thumbDimension, thumbMaxBytes } = config.parcels;
      const ids = couriers.map((courier) => courier.id);
      expect(new Set(ids).size).toBe(ids.length);
      // * "other" es la opción "Otra" de la app.
      for (const id of ids) expect(id).toMatch(/^(?!other$)[a-z][a-z0-9-]{1,39}$/);
      expect(maxPhotoBytes).toBeLessThanOrEqual(2_097_152);
      expect(thumbDimension).toBeLessThan(maxPhotoDimension);
      expect(thumbMaxBytes).toBeLessThan(maxPhotoBytes);
      for (const parcel of demo.parcels ?? []) {
        expect([...ids, "other"]).toContain(parcel.courier);
        expect(Boolean(parcel.courierOther)).toBe(parcel.courier === "other");
        const recipient = demo.residents.find((resident) => resident.email === parcel.recipientEmail);
        if (parcel.recipientEmail) expect(recipient?.unitId).toBe(parcel.unitId);
        else expect(parcel.recipientName).toBeTruthy();
      }
    });

    it("limita las fotos de cada mascota a entre 1 y 3, livianas", () => {
      const { maxPhotosPerPet, maxPhotoDimension, maxPhotoBytes, photoQuality, thumbDimension, thumbMaxBytes } =
        config.pets;
      // * La base guarda hasta 3 (sort_order entre 0 y 2).
      expect(Number.isInteger(maxPhotosPerPet)).toBe(true);
      expect(maxPhotosPerPet).toBeGreaterThanOrEqual(1);
      expect(maxPhotosPerPet).toBeLessThanOrEqual(3);
      expect(maxPhotoBytes).toBeLessThanOrEqual(2_097_152);
      expect(photoQuality).toBeGreaterThan(0);
      expect(photoQuality).toBeLessThanOrEqual(1);
      expect(thumbDimension).toBeLessThan(maxPhotoDimension);
      expect(thumbMaxBytes).toBeLessThan(maxPhotoBytes);
    });

    it("define el aviso y las extensiones del plazo de las visitas", () => {
      const { warningMinutes, extendHourOptions } = config.visitors;
      expect(Number.isInteger(warningMinutes)).toBe(true);
      expect(warningMinutes).toBeGreaterThan(0);
      expect(warningMinutes).toBeLessThan(rules.maxHours * 60);
      expect(extendHourOptions.length).toBeGreaterThan(0);
      for (const hours of extendHourOptions) {
        expect(Number.isInteger(hours)).toBe(true);
        expect(hours).toBeGreaterThan(0);
        expect(hours).toBeLessThanOrEqual(rules.maxHours);
      }
      expect(new Set(extendHourOptions).size).toBe(extendHourOptions.length);
    });

    it("usa bloques de 15, 30 o 60 minutos que dividen la duración máxima, como pide la base", () => {
      expect([15, 30, 60]).toContain(rules.slotMinutes);
      expect(60 % rules.slotMinutes).toBe(0);
      expect((rules.maxHours * 60) % rules.slotMinutes).toBe(0);
    });

    it("define avisos con id único, título y mensaje", () => {
      const notices = config.parking.notices ?? [];
      expect(duplicates(notices.map((notice) => notice.id))).toEqual([]);
      for (const notice of notices) {
        expect(notice.title.trim(), notice.id).not.toBe("");
        expect(notice.message.trim(), notice.id).not.toBe("");
      }
    });

    it("deja al menos un estacionamiento para todos", () => {
      expect(spots.some((spot) => !spot.accessible)).toBe(true);
    });
  });

  describe("datos demo", () => {
    it("no repite viviendas ni residentes", () => {
      expect(duplicates(demo.units.map((unit) => unit.id))).toEqual([]);
      expect(duplicates(demo.residents.map((resident) => resident.id))).toEqual([]);
    });

    it("asigna vivienda existente a quien vive en el condominio y ninguna al personal", () => {
      const ids = new Set(demo.units.map((unit) => unit.id));
      for (const resident of demo.residents) {
        if (resident.unitId) expect(ids).toContain(resident.unitId);
        if (requiresUnit(resident.role)) expect(resident.unitId, resident.id).toBeDefined();
        if (isStaff(resident.role)) expect(resident.unitId, resident.id).toBeUndefined();
      }
    });

    it("tiene un usuario demo para cada perfil de personal", () => {
      for (const role of roles.filter(isStaff)) {
        expect(
          demo.residents.some((resident) => resident.role === role && !resident.unitId),
          role,
        ).toBe(true);
      }
    });

    it("tiene una persona por cada perfil: los E2E con Supabase entran como ellas", () => {
      for (const role of roles) {
        expect(
          demo.residents.some((resident) => resident.role === role),
          role,
        ).toBe(true);
      }
    });

    it("tiene patentes demo válidas, sin repetir y de viviendas existentes", () => {
      const ids = new Set(demo.units.map((unit) => unit.id));
      const plates = (demo.vehicles ?? []).map((vehicle) => vehicle.plate);
      expect(new Set(plates).size).toBe(plates.length);
      for (const vehicle of demo.vehicles ?? []) {
        expect(ids).toContain(vehicle.unitId);
        expect(normalizePlate(vehicle.plate), vehicle.plate).toBe(vehicle.plate);
      }
    });

    it("tiene categorías de mantención con id válido y sin repetir, y solicitudes demo coherentes", () => {
      const ids = config.maintenance.categories.map((category) => category.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
      for (const request of demo.maintenance ?? []) {
        expect(ids).toContain(request.category);
        expect(demo.residents.map((r) => r.email)).toContain(request.reporterEmail);
        if (request.scope === "unit") expect(demo.units.map((u) => u.id)).toContain(request.unitId);
        else expect(request.unitId).toBeUndefined();
      }
    });

    it("usa correos de un dominio reservado (no reales)", () => {
      for (const resident of demo.residents) expect(resident.email).toMatch(/@[a-z0-9.-]+\.(invalid|test|example)$/);
    });

    it("usa un directorio ficticio: correos reservados, teléfonos 0000 y enlaces de ejemplo", () => {
      const { groups, links } = demo.directory;
      expect(duplicates(groups.map((group) => group.id))).toEqual([]);
      const people = groups.flatMap((group) => [group, ...group.contacts]);
      for (const { email } of people) if (email) expect(email).toMatch(/@[a-z0-9.-]+\.(invalid|test|example)$/);
      for (const { phone } of people) if (phone) expect(phone).toMatch(/0000/);
      for (const link of links) expect(new URL(link.url).hostname).toMatch(/(^|\.)example\.(com|org|net)$/);
    });
  });
});
