import { describe, expect, it } from "vitest";
import type { ResidentsImport } from "@/types/content";
import { buildResidentsSql, normalizeEmail, normalizePhone } from "./residents-sql";

const units = [
  { code: "casa-1", label: "Casa 1" },
  { code: "casa-2", label: "Casa 2" },
];
const spots = [{ id: "1", label: "Estacionamiento 1", accessible: true }];

describe("normalizeEmail", () => {
  it("quita espacios, pasa a minúsculas y rechaza lo que no es correo", () => {
    expect(normalizeEmail(" Ana_ Perez@Demo.invalid ")).toBe("ana_perez@demo.invalid");
    expect(normalizeEmail("sin arroba")).toBeNull();
  });
});

describe("normalizePhone", () => {
  it("formatea celulares chilenos con o sin el 56", () => {
    expect(normalizePhone("56912345678")).toBe("+56 9 1234 5678");
    expect(normalizePhone("9 1234 5678")).toBe("+56 9 1234 5678");
    expect(normalizePhone("1234")).toBeNull();
  });
});

describe("buildResidentsSql", () => {
  it("crea viviendas, estacionamientos, personas con sus viviendas y patentes", () => {
    const data: ResidentsImport = {
      units,
      people: [
        {
          name: "Ana O'Brien",
          email: "ana@demo.invalid",
          rut: "12.345.678-5",
          phone: "56912345678",
          units: [
            { code: "casa-1", relation: "owner" },
            { code: "casa-2", relation: "owner" },
          ],
          plates: [{ unitCode: "casa-1", plate: "bbcc-12" }],
        },
        // * El personal (ej: quien mantiene la app) no tiene vivienda.
        { name: "Super Admin", email: "admin@demo.invalid", role: "superadmin", units: [] },
      ],
    };
    const { sql, warnings, stats } = buildResidentsSql("test-condo", data, spots);
    expect(sql).toContain("(select 1 from public.communities where id = 'test-condo')");
    expect(sql).toContain("ya tiene personas");
    expect(sql).toContain("('test-condo', 'casa-2', 'Casa 2')");
    expect(sql).toContain("('test-condo', '1', 'Estacionamiento 1', true, 0)");
    expect(sql).toContain("'Ana O''Brien', 'ana@demo.invalid', '12345678-5', '+56 9 1234 5678', 'resident'");
    expect(sql).toContain("'BBCC12'");
    expect(sql).toContain("'Super Admin', 'admin@demo.invalid', null, null, 'superadmin'");
    expect(warnings).toEqual([]);
    expect(stats).toEqual({ units: 2, spots: 1, people: 2, withEmail: 2, memberships: 2, vehicles: 1 });
  });

  it("descarta lo inválido con avisos que no muestran los datos de la persona", () => {
    const data: ResidentsImport = {
      units,
      people: [
        { name: "Ana Demo", rut: "12.345.678-9", phone: "123", units: [{ code: "casa-1", relation: "owner" }], plates: [{ unitCode: "casa-1", plate: "MOTO" }] },
      ],
    };
    const { sql, warnings } = buildResidentsSql("test-condo", data, spots);
    expect(sql).toContain("'Ana Demo', null, null, null, 'resident'");
    expect(warnings).toHaveLength(4);
    expect(warnings.every((warning) => warning.startsWith("persona #1 (Casa 1)") && !warning.includes("Ana"))).toBe(true);
  });

  it("no acepta un correo repetido ni una vivienda que no existe", () => {
    const person = { name: "Ana", email: "ana@demo.invalid", units: [{ code: "casa-1", relation: "owner" as const }] };
    expect(() => buildResidentsSql("test-condo", { units, people: [person, person] }, spots)).toThrow("correo repetido");
    expect(() =>
      buildResidentsSql("test-condo", { units, people: [{ ...person, units: [{ code: "casa-9", relation: "owner" }] }] }, spots),
    ).toThrow('"casa-9"');
  });
});
