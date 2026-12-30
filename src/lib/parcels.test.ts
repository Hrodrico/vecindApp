import { describe, expect, it } from "vitest";
import type { ExpectedParcel, Parcel, Person, UnitRelation } from "@/types/content";
import {
  canViewParcel,
  courierLabel,
  currentExpected,
  isParcelLate,
  parcelChanges,
  isParcelOwner,
  matchExpected,
  matchRejected,
  packagesLabel,
  parcelInstructions,
  parcelMessage,
  isPreviousHouseholdParcel,
  parcelPickups,
  parcelRecipients,
  parcelSearchText,
  parseAuthorization,
  parseClose,
  parseExpectedParcel,
  parseParcel,
  parseParcelSettings,
  parseRecipient,
  sortPendingParcels,
  type ExpectedParcelFields,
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
  letter: "",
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
  letter: false,
  important: false,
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
        letter: false,
      },
    });
  });

  it("una carta certificada no es frágil ni refrigerada", () => {
    expect(parseParcel({ ...fields, letter: "on", fragile: "on", refrigerated: "on" }, context)).toMatchObject({
      ok: true,
      input: { letter: true, fragile: false, refrigerated: false },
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

  it("rechaza a una persona de otra casa, paquetes fuera de rango y una empresa desconocida", () => {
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

  it("una que llegó antes que el hogar de ahora no es de ellos: ni aviso ni retiro; si se mudó con ellos, sí", () => {
    const arrived = (id: string, livingSince?: string) => ({
      ...person(id, "tenant"),
      memberships: [{ unitId: "u1", relation: "tenant" as const, livingSince }],
    });
    const old = parcel({ recipientId: undefined, forHolders: true, receivedAt: "2026-12-08T12:00:00Z" });
    const people = [arrived("nueva", "2026-12-10T12:00:00Z")];
    expect(parcelRecipients(old, people)).toEqual([]);
    expect(parcelPickups(old, people)).toEqual([]);
    expect(isPreviousHouseholdParcel(old, people)).toBe(true);
    expect(isPreviousHouseholdParcel(old, [])).toBe(false);
    // * El dueño que aún no vuelve: "infinity" en la base.
    expect(parcelPickups(old, [arrived("hijo", "infinity")])).toEqual([]);

    const moved = { ...old, movedAt: "2026-12-10T12:00:00Z" };
    expect(parcelPickups(moved, people)).toHaveLength(1);
    expect(isPreviousHouseholdParcel(moved, people)).toBe(false);
    expect(parcelRecipients(old, [arrived("de-siempre")])).toHaveLength(1);
  });
});

describe("atrasadas", () => {
  it("lo está a los 3 días y, si es refrigerada o importante, al día siguiente", () => {
    const twoDays = parcel({ receivedAt: "2026-12-10T12:00:00Z" });
    expect(isParcelLate(twoDays, now)).toBe(false);
    expect(isParcelLate({ ...twoDays, receivedAt: "2026-12-08T12:00:00Z" }, now)).toBe(true);
    expect(isParcelLate({ ...twoDays, refrigerated: true }, now)).toBe(true);
    expect(isParcelLate({ ...twoDays, important: true }, now)).toBe(true);
    expect(isParcelLate({ ...twoDays, status: "delivered", refrigerated: true }, now)).toBe(false);
  });

  it("dice cuándo pasa a atrasada cada una que aún no lo está", () => {
    const twoDays = parcel({ receivedAt: "2026-12-10T12:00:00Z" });
    expect(parcelChanges([twoDays], now)).toEqual(["2026-12-13T12:00:00.000Z"]);
    expect(
      parcelChanges(
        [
          { ...twoDays, refrigerated: true },
          { ...twoDays, status: "delivered" },
        ],
        now,
      ),
    ).toEqual([]);
  });

  it("ordena primero las que hay que revisar, luego las atrasadas, las importantes y la más antigua", () => {
    const list = [
      parcel({ id: "nueva" }),
      parcel({ id: "carta", letter: true, important: true }),
      parcel({ id: "hoy", receivedAt: "2026-12-12T09:00:00Z" }),
      parcel({ id: "atrasada", receivedAt: "2026-12-01T12:00:00Z" }),
      parcel({ id: "revisar", notMineAt: "2026-12-12T13:00:00Z" }),
    ];
    expect(sortPendingParcels(list, now).map((p) => p.id)).toEqual(["revisar", "atrasada", "carta", "hoy", "nueva"]);
  });
});

describe("textos", () => {
  it("nombra la empresa de la lista o la escrita", () => {
    expect(courierLabel(couriers, "tienda")).toBe("Tienda");
    expect(courierLabel(couriers, "other", "Despacho")).toBe("Despacho");
    expect(courierLabel(couriers, "antigua")).toBe("antigua");
    expect(packagesLabel(1, "Tienda")).toBe("1 paquete de Tienda");
    expect(packagesLabel(2, "Tienda")).toBe("2 paquetes de Tienda");
    expect(packagesLabel(1, "Tienda", true)).toBe("1 carta certificada de Tienda");
  });

  it("busca sin tildes por destinatario, casa, empresa y quien la retiró", () => {
    const text = parcelSearchText(parcel({ deliveredToName: "José Díaz" }), "Casa 4", "Tienda");
    for (const word of ["ana", "casa 4", "tienda", "jose diaz"]) expect(text).toContain(word);
  });

  it("escribe el mensaje de WhatsApp con saludo, pedido y gracias", () => {
    const data = {
      personName: "Ana Soto",
      packages: "1 paquete de Tienda",
      refrigerated: false,
      letter: false,
      late: false,
    };
    expect(parcelMessage(data)).toBe(
      "Hola Ana, ¿cómo estás? Llegó una encomienda para ti a la conserjería: 1 paquete de Tienda. Cuando puedas, pasa a retirarla, por favor. ¡Gracias!",
    );
    expect(parcelMessage({ ...data, late: true })).toBe(
      "Hola Ana, ¿qué tal? Te recordamos que tienes una encomienda en la conserjería: 1 paquete de Tienda. Favor, retirar apenas puedas. ¡Gracias!",
    );
    expect(parcelMessage({ ...data, recipientName: "Rosa Díaz", late: true, refrigerated: true })).toBe(
      "Hola Ana, ¿qué tal? Te recordamos que hay una encomienda a nombre de Rosa Díaz en la conserjería: 1 paquete de Tienda. Es refrigerada, así que retírala lo antes posible, por favor. ¡Gracias!",
    );
    expect(parcelMessage({ ...data, letter: true, packages: "1 carta certificada de Tienda" })).toBe(
      "Hola Ana, ¿cómo estás? Llegó correspondencia para ti a la conserjería: 1 carta certificada de Tienda. Puede tener plazos, así que retírala lo antes posible, por favor. ¡Gracias!",
    );
  });
});

const expectedItem = (id: string, overrides: Partial<ExpectedParcel> = {}): ExpectedParcel => ({
  id,
  unitId: "u1",
  personId: "ana",
  courier: "tienda",
  expectedOn: "2026-12-12",
  letter: false,
  instruction: "receive",
  ...overrides,
});

const expectedFields: ExpectedParcelFields = {
  courier: "tienda",
  courierOther: "",
  expectedOn: "2026-12-12",
  letter: "",
  instruction: "receive",
  note: "",
};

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
      parseExpectedParcel({ ...expectedFields, expectedOn }, { couriers, today: "2026-12-12" }).ok;
    expect(parse("2026-12-12")).toBe(true);
    expect(parse("2026-12-11")).toBe(false);
    expect(parse("2027-12-12")).toBe(false);
    expect(parse("")).toBe(false);
  });

  it("una carta certificada siempre es importante: no se puede rechazar", () => {
    const parse = (overrides: Partial<ExpectedParcelFields>) =>
      parseExpectedParcel({ ...expectedFields, ...overrides }, { couriers, today: "2026-12-12" });
    expect(parse({ instruction: "reject", note: " Pedido 1234 " })).toMatchObject({
      ok: true,
      input: { instruction: "reject", note: "Pedido 1234", letter: false },
    });
    expect(parse({ letter: "on", instruction: "reject" })).toMatchObject({
      ok: true,
      input: { instruction: "important", letter: true },
    });
    expect(parse({ instruction: "botarla" }).ok).toBe(false);
    expect(parse({ note: "x".repeat(101) }).ok).toBe(false);
  });

  it("deja de mostrar los anuncios una semana después del día esperado; con una indicación, un mes", () => {
    const list = [
      expectedItem("futuro", { expectedOn: "2026-12-20" }),
      expectedItem("vigente", { expectedOn: "2026-12-05" }),
      expectedItem("vencido", { expectedOn: "2026-12-04" }),
      expectedItem("carta", { expectedOn: "2026-11-12", letter: true, instruction: "important" }),
      expectedItem("rechazo vencido", { expectedOn: "2026-11-11", instruction: "reject" }),
    ];
    expect(currentExpected(list, "2026-12-12").map((e) => e.id)).toEqual(["carta", "vigente", "futuro"]);
  });

  it("muestra a la caseta las indicaciones, primero las que no se reciben", () => {
    const list = [
      expectedItem("normal"),
      expectedItem("importante", { instruction: "important" }),
      expectedItem("rechazo", { instruction: "reject", expectedOn: "2026-12-14" }),
    ];
    expect(parcelInstructions(list, "2026-12-12").map((e) => e.id)).toEqual(["rechazo", "importante"]);
  });

  it("al registrar, cumple el anuncio que calza y nunca el de una que no se debía recibir", () => {
    const arrived = { unitId: "u1", courier: "tienda", letter: false };
    const normal = expectedItem("normal");
    const important = expectedItem("importante", { instruction: "important" });
    const reject = expectedItem("rechazo", { instruction: "reject" });
    const letter = expectedItem("carta", { letter: true, instruction: "important", courier: "correo" });
    expect(matchExpected(arrived, [normal, important])?.id).toBe("importante");
    expect(matchExpected(arrived, [reject, letter])).toBeUndefined();
    // * Quien espera una carta no siempre sabe qué empresa la trae.
    expect(matchExpected({ ...arrived, letter: true }, [normal, letter])?.id).toBe("carta");
    expect(matchExpected({ ...arrived, unitId: "u2" }, [normal])).toBeUndefined();

    expect(matchRejected(arrived, [normal, reject])?.id).toBe("rechazo");
    expect(matchRejected({ ...arrived, courier: "otra" }, [reject])).toBeUndefined();
    expect(matchRejected({ ...arrived, letter: true }, [reject])).toBeUndefined();
  });

  it("cerrar exige un motivo de la lista y explicar cualquier otro", () => {
    expect(parseClose("moved", " Se fue en marzo ")).toEqual({ ok: true, reason: "moved", note: "Se fue en marzo" });
    expect(parseClose("other", " ").ok).toBe(false);
    expect(parseClose("other", "Llegó dañada").ok).toBe(true);
    // * Las devoluciones las hace quien compró, y "refused" lo registra la caseta desde la indicación.
    for (const reason of ["returned", "administration", "refused", "otro"])
      expect(parseClose(reason, "x").ok).toBe(false);
    expect(parseClose("moved", "x".repeat(301)).ok).toBe(false);
  });

  it("los días de cada aviso van dentro de su rango", () => {
    expect(parseParcelSettings("1", "5")).toEqual({ ok: true, settings: { reminderDays: 1, adminAlertDays: 5 } });
    for (const [reminder, alert] of [
      ["0", "5"],
      ["8", "5"],
      ["1", "31"],
      ["1", ""],
      ["1", "2.5"],
    ])
      expect(parseParcelSettings(reminder, alert).ok, `${reminder}/${alert}`).toBe(false);
  });
});
