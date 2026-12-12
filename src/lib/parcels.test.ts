import { describe, expect, it } from "vitest";
import type { Parcel, Person, UnitRelation } from "@/types/content";
import {
  canViewParcel,
  courierLabel,
  currentExpected,
  isParcelLate,
  isParcelOwner,
  packagesLabel,
  parcelMessage,
  parcelPickups,
  parcelRecipients,
  parcelSearchText,
  parseAuthorization,
  parseClose,
  parseExpectedParcel,
  parseParcel,
  parseRecipient,
  sortPendingParcels,
  type ParcelFormFields,
} from "./parcels";

const couriers = [{ id: "tienda", label: "Tienda" }];
const people = [
  { id: "ana", unitId: "u1", name: "Ana Soto" },
  { id: "luis", unitId: "u2", name: "Luis Rojas" },
];
const context = { unitIds: ["u1", "u2"], people, couriers };
const fields: ParcelFormFields = {
  unitId: "u1",
  recipient: "ana",
  recipientName: "",
  packages: "1",
  courier: "tienda",
  courierOther: "",
  description: "",
  fragile: "",
  refrigerated: "",
};

const now = new Date("2026-12-12T15:00:00Z");
const parcel = (overrides: Partial<Parcel> = {}): Parcel => ({
  id: "e1",
  unitId: "u1",
  recipientId: "ana",
  recipientName: "Ana Soto",
  forHolders: false,
  packages: 1,
  courier: "tienda",
  fragile: false,
  refrigerated: false,
  status: "pending",
  receivedAt: "2026-12-12T12:00:00Z",
  ...overrides,
});
const person = (id: string, relation: UnitRelation, unitId = "u1", active = true): Person => ({
  id,
  name: id,
  role: "resident",
  active,
  memberships: [{ unitId, relation }],
});

describe("parseParcel", () => {
  it("acepta una encomienda para alguien de la casa", () => {
    expect(parseParcel({ ...fields, packages: "2", description: " Caja ", fragile: "on" }, context)).toEqual({
      ok: true,
      input: {
        unitId: "u1",
        recipientId: "ana",
        packages: 2,
        courier: "tienda",
        courierOther: undefined,
        description: "Caja",
        fragile: true,
        refrigerated: false,
      },
    });
  });

  it("pide el nombre escrito si es para otra persona y la empresa si es otra", () => {
    const missing = parseParcel({ ...fields, recipient: "other", courier: "other" }, context);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(Object.keys(missing.fieldErrors).toSorted()).toEqual(["courierOther", "recipientName"]);

    const complete = parseParcel(
      { ...fields, recipient: "other", recipientName: "Rosa Díaz", courier: "other", courierOther: "Despacho" },
      context,
    );
    expect(complete).toMatchObject({
      ok: true,
      input: { recipientName: "Rosa Díaz", courier: "other", courierOther: "Despacho" },
    });
  });

  it("rechaza a una persona de otra casa, bultos fuera de rango y una empresa desconocida", () => {
    const result = parseParcel({ ...fields, recipient: "luis", packages: "51", courier: "x" }, context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors).toSorted()).toEqual(["courier", "packages", "recipient"]);
    for (const packages of ["0", "1.5", "dos", ""])
      expect(parseParcel({ ...fields, packages }, context).ok, packages).toBe(false);
  });

  it("al corregir, exige la casa y el destinatario", () => {
    const result = parseRecipient({ unitId: "", recipient: "", recipientName: "" }, context);
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { unitId: "Este campo es requerido", recipient: "Este campo es requerido" },
    });
  });
});

describe("quién la ve y a quién se avisa", () => {
  const viewer = (id: string, holderUnitIds: string[] = [], manager = false) => ({ id, holderUnitIds, manager });

  it("la ve solo su destinatario, no el resto de la casa", () => {
    expect(isParcelOwner(parcel(), viewer("ana"))).toBe(true);
    expect(canViewParcel(parcel(), viewer("pareja", ["u1"]))).toBe(false);
    expect(canViewParcel(parcel(), viewer("conserje", [], true))).toBe(true);
  });

  it("si el nombre no es de la casa, la ven y reciben el aviso sus titulares", () => {
    const other = parcel({ recipientId: undefined, forHolders: true });
    expect(isParcelOwner(other, viewer("pareja", ["u1"]))).toBe(true);
    expect(isParcelOwner(other, viewer("hijo"))).toBe(false);
    const all = [
      person("a", "owner"),
      person("b", "other"),
      person("c", "tenant"),
      person("d", "owner", "u2"),
      person("e", "owner", "u1", false),
    ];
    expect(parcelRecipients(other, all).map((p) => p.id)).toEqual(["a", "c"]);
  });

  it("la retira cualquiera de la casa y el destinatario va primero, aunque se haya mudado", () => {
    const all = [person("hijo", "other"), person("ana", "owner", "u2"), person("vecino", "owner", "u2")];
    expect(parcelPickups(parcel(), all).map((p) => p.id)).toEqual(["ana", "hijo"]);
  });
});

describe("atrasadas", () => {
  it("lo está a los 3 días y, si es refrigerada, al día siguiente", () => {
    const twoDays = parcel({ receivedAt: "2026-12-10T12:00:00Z" });
    expect(isParcelLate(twoDays, now)).toBe(false);
    expect(isParcelLate({ ...twoDays, receivedAt: "2026-12-08T12:00:00Z" }, now)).toBe(true);
    expect(isParcelLate({ ...twoDays, refrigerated: true }, now)).toBe(true);
    expect(isParcelLate({ ...twoDays, status: "delivered", refrigerated: true }, now)).toBe(false);
  });

  it("ordena primero las que hay que revisar, luego las atrasadas y la más antigua", () => {
    const list = [
      parcel({ id: "nueva" }),
      parcel({ id: "hoy", receivedAt: "2026-12-12T09:00:00Z" }),
      parcel({ id: "atrasada", receivedAt: "2026-12-01T12:00:00Z" }),
      parcel({ id: "revisar", notMineAt: "2026-12-12T13:00:00Z" }),
    ];
    expect(sortPendingParcels(list, now).map((p) => p.id)).toEqual(["revisar", "atrasada", "hoy", "nueva"]);
  });
});

describe("textos", () => {
  it("nombra la empresa de la lista o la escrita", () => {
    expect(courierLabel(couriers, "tienda")).toBe("Tienda");
    expect(courierLabel(couriers, "other", "Despacho")).toBe("Despacho");
    expect(courierLabel(couriers, "antigua")).toBe("antigua");
    expect(packagesLabel(1, "Tienda")).toBe("1 bulto de Tienda");
    expect(packagesLabel(2, "Tienda")).toBe("2 bultos de Tienda");
  });

  it("busca sin tildes por destinatario, casa, empresa y quien la retiró", () => {
    const text = parcelSearchText(parcel({ deliveredToName: "José Díaz" }), "Casa 4", "Tienda");
    for (const word of ["ana", "casa 4", "tienda", "jose diaz"]) expect(text).toContain(word);
  });

  it("escribe el mensaje de WhatsApp", () => {
    const data = { personName: "Ana Soto", packages: "2 bultos de Tienda", refrigerated: false, late: false };
    expect(parcelMessage(data)).toBe(
      "Hola Ana, llegó una encomienda para ti en la conserjería: 2 bultos de Tienda. Puedes pasar a retirarla.",
    );
    expect(parcelMessage({ ...data, recipientName: "Rosa Díaz", late: true, refrigerated: true })).toBe(
      "Hola Ana, te recordamos que hay una encomienda a nombre de Rosa Díaz en la conserjería: 2 bultos de Tienda. Es refrigerada: retírala pronto, por favor.",
    );
  });
});

describe("autorizar, anunciar y cerrar", () => {
  it("el autorizado lleva nombre, apellido y un RUT válido o pasaporte", () => {
    const base = { firstName: "Rosa", lastName: "Díaz", foreignDocument: "" };
    expect(parseAuthorization({ ...base, rut: "11.111.111-1" })).toEqual({
      ok: true,
      input: { name: "Rosa Díaz", rut: "11111111-1" },
    });
    expect(parseAuthorization({ ...base, rut: "11.111.111-2" }).ok).toBe(false);
    expect(parseAuthorization({ ...base, rut: "ab12345", foreignDocument: "on" })).toMatchObject({
      ok: true,
      input: { foreignId: "AB12345" },
    });
  });

  it("solo se anuncia desde hoy y con un plazo razonable", () => {
    const parse = (expectedOn: string) =>
      parseExpectedParcel({ courier: "tienda", courierOther: "", expectedOn }, { couriers, today: "2026-12-12" }).ok;
    expect(parse("2026-12-12")).toBe(true);
    expect(parse("2026-12-11")).toBe(false);
    expect(parse("2027-12-12")).toBe(false);
    expect(parse("")).toBe(false);
  });

  it("deja de mostrar los anuncios una semana después del día esperado", () => {
    const item = (id: string, expectedOn: string) => ({
      id,
      unitId: "u1",
      personId: "ana",
      courier: "tienda",
      expectedOn,
    });
    const list = [item("futuro", "2026-12-20"), item("vigente", "2026-12-05"), item("vencido", "2026-12-04")];
    expect(currentExpected(list, "2026-12-12").map((e) => e.id)).toEqual(["vigente", "futuro"]);
  });

  it("cerrar exige un motivo de la lista", () => {
    expect(parseClose("administration", " Se llevó a la oficina ")).toEqual({
      ok: true,
      reason: "administration",
      note: "Se llevó a la oficina",
    });
    expect(parseClose("otro", "").ok).toBe(false);
    expect(parseClose("returned", "x".repeat(301)).ok).toBe(false);
  });
});
