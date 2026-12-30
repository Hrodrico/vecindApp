import { describe, expect, it } from "vitest";
import { matchesSearch, searchWords } from "@/lib/search";
import type { Person } from "@/types/content";
import {
  canManagePlates,
  canBlock,
  unitFullyBlocked,
  canResetSecureLogin,
  secureLoginOffNotice,
  secureLoginText,
  plateSearchText,
  plateUnits,
  assignableRoles,
  householdName,
  canAssignRole,
  inactiveNeighbors,
  isUnitHolder,
  isValidMove,
  neighborSearchText,
  neighborUnits,
  parseOwnPhone,
  parsePerson,
  peopleWithoutUnit,
  householdDeparture,
  householdText,
  movesHousehold,
} from "./residents";

const units = [
  { id: "u1", label: "Casa 1" },
  { id: "u2", label: "Casa 2" },
];

const person = (over: Partial<Person>): Person => ({
  id: "p",
  name: "Persona",
  role: "resident",
  active: true,
  memberships: [],
  ...over,
});

describe("householdName", () => {
  const at = (unitId: string) => [{ unitId, relation: "owner" as const }];
  const father = person({ id: "a", name: "Juan Andrés Pérez Soto", memberships: at("u1") });
  const son = person({ id: "b", name: "Juan Pablo Pérez Rojas", memberships: at("u1") });

  it("da el nombre y el primer apellido", () => {
    expect(householdName(father, [father])).toBe("Juan Pérez");
  });

  it("da el nombre completo si en la casa vive otra persona con el mismo nombre corto", () => {
    expect(householdName(father, [father, son])).toBe("Juan Andrés Pérez Soto");
  });

  it("no cuenta a quien vive en otra casa ni a quien está dado de baja", () => {
    const elsewhere = { ...son, memberships: at("u2") };
    expect(householdName(father, [father, elsewhere, { ...son, active: false }])).toBe("Juan Pérez");
  });
});

const people: Person[] = [
  person({
    id: "ana",
    name: "Ana Pérez",
    email: "ana@demo.invalid",
    memberships: [{ unitId: "u1", relation: "tenant" }],
  }),
  person({ id: "beto", name: "Beto Soto", memberships: [{ unitId: "u1", relation: "owner" }] }),
  person({ id: "caro", name: "Caro Díaz", memberships: [{ unitId: "u2", relation: "owner" }] }),
  person({ id: "dani", name: "Dani Baja", active: false, memberships: [{ unitId: "u2", relation: "tenant" }] }),
  person({ id: "eli", name: "Eli Sin Casa" }),
  person({ id: "conserje", name: "Conserjería", role: "concierge" }),
  person({ id: "super", name: "Super Administrador", role: "superadmin" }),
];

const vehicles = [
  { id: "v1", unitId: "u1", plate: "BBCC12" },
  { id: "v2", unitId: "u2", plate: "AB1234" },
];

describe("neighborUnits", () => {
  const [casa1, casa2] = neighborUnits(units, people, vehicles);

  it("agrupa por vivienda: propietarios primero y solo personas activas", () => {
    expect(casa1.people.map((p) => p.id)).toEqual(["beto", "ana"]);
    expect(casa2.people.map((p) => p.id)).toEqual(["caro"]);
    expect(casa1.vehicles.map((v) => v.plate)).toEqual(["BBCC12"]);
  });

  it("es arrendada si vive un arrendatario activo (uno dado de baja no cuenta)", () => {
    expect(casa1.rented).toBe(true);
    expect(casa2.rented).toBe(false);
  });

  it("busca por vivienda, nombre sin tildes, correo y patente con o sin guion", () => {
    const found = (neighbor: typeof casa1, query: string) =>
      matchesSearch(neighborSearchText(neighbor), searchWords(query));
    expect(found(casa1, "perez")).toBe(true);
    expect(found(casa1, "bbcc-12")).toBe(true);
    expect(found(casa1, "BBCC12")).toBe(true);
    expect(found(casa1, "casa 1")).toBe(true);
    expect(found(casa1, "caro")).toBe(false);
    expect(found(casa2, "")).toBe(true);
  });
});

describe("personas fuera de una vivienda", () => {
  it("lista vecinos activos sin vivienda y vecinos dados de baja, sin el personal ni el super administrador", () => {
    expect(peopleWithoutUnit(people).map((p) => p.id)).toEqual(["eli"]);
    expect(inactiveNeighbors(people).map((p) => p.id)).toEqual(["dani"]);
  });
});

describe("perfiles", () => {
  const admin = { id: "admin", role: "admin" as const };
  const superadmin = { id: "super", role: "superadmin" as const };

  it("administración asigna perfiles de vecinos; el super administrador, todos", () => {
    expect(assignableRoles("admin")).toEqual(["resident", "committee", "events"]);
    expect(assignableRoles("superadmin")).toContain("concierge");
    expect(assignableRoles("resident")).toEqual([]);
  });

  it("administración no da ni quita perfiles de personal, y nadie cambia el suyo", () => {
    expect(canAssignRole(admin, { id: "x", role: "resident" }, "committee")).toBe(true);
    expect(canAssignRole(admin, { id: "x", role: "resident" }, "admin")).toBe(false);
    expect(canAssignRole(admin, { id: "x", role: "concierge" }, "resident")).toBe(false);
    expect(canAssignRole(admin, admin, "superadmin")).toBe(false);
    expect(canAssignRole(superadmin, { id: "x", role: "resident" }, "concierge")).toBe(true);
    expect(canAssignRole(superadmin, superadmin, "resident")).toBe(false);
    // * Sin cambio de perfil, siempre (ej: editar el teléfono).
    expect(canAssignRole(admin, { id: "x", role: "concierge" }, "concierge")).toBe(true);
  });
});

describe("parsePerson", () => {
  const fields = {
    name: " Ana Pérez ",
    email: " Ana@Demo.Invalid ",
    phone: "912345678",
    rut: "12.345.678-5",
    foreignDocument: "",
    role: "resident",
  };

  it("normaliza los datos de contacto", () => {
    expect(parsePerson(fields)).toEqual({
      ok: true,
      input: {
        name: "Ana Pérez",
        email: "ana@demo.invalid",
        phone: "9 1234 5678",
        rut: "12345678-5",
        role: "resident",
      },
    });
  });

  it("un residente extranjero guarda su pasaporte en vez del RUT", () => {
    const parsed = parsePerson({ ...fields, rut: "x 1234567", foreignDocument: "on" });
    expect(parsed).toMatchObject({ ok: true, input: { foreignId: "X1234567" } });
    if (parsed.ok) expect(parsed.input.rut).toBeUndefined();
  });

  it("correo, celular y RUT son opcionales", () => {
    expect(parsePerson({ ...fields, email: "", phone: "", rut: "" })).toMatchObject({
      ok: true,
      input: { email: undefined },
    });
  });

  it("marca cada campo inválido", () => {
    const parsed = parsePerson({ name: "", email: "ana@", phone: "12", rut: "1-1", foreignDocument: "", role: "jefe" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok)
      expect(Object.keys(parsed.fieldErrors).toSorted()).toEqual(["email", "name", "phone", "role", "rut"]);
  });
});

describe("isValidMove", () => {
  const memberships = [{ unitId: "u1", relation: "owner" as const }];
  it("la mudanza va a otra vivienda existente donde aún no está", () => {
    expect(isValidMove(memberships, "u1", "u2", ["u1", "u2"])).toBe(true);
    expect(isValidMove(memberships, "u1", "u1", ["u1", "u2"])).toBe(false);
    expect(isValidMove(memberships, "u1", "u9", ["u1", "u2"])).toBe(false);
    expect(isValidMove(memberships, "u2", "u1", ["u1", "u2"])).toBe(false);
  });
});

describe("patentes por el comité", () => {
  const committeeGrants = ["committeeVehicles"] as const;

  it("la administración siempre; el comité solo si lo habilitan; nadie más", () => {
    expect(canManagePlates({ role: "admin" })).toBe(true);
    expect(canManagePlates({ role: "superadmin" })).toBe(true);
    expect(canManagePlates({ role: "committee" })).toBe(false);
    expect(canManagePlates({ role: "committee", committeeGrants })).toBe(true);
    expect(canManagePlates({ role: "resident", committeeGrants })).toBe(false);
    expect(canManagePlates({ role: "concierge", committeeGrants })).toBe(false);
  });

  it("agrupa nombres cortos y patentes por vivienda y se busca por patente", () => {
    const units = [
      { id: "u1", label: "Casa 1" },
      { id: "u2", label: "Casa 2" },
    ];
    const grouped = plateUnits(
      units,
      [{ unitId: "u1", name: "Ana Pérez" }],
      [
        { id: "v2", unitId: "u1", plate: "ZZZZ99" },
        { id: "v1", unitId: "u1", plate: "BBCC12" },
      ],
    );
    expect(grouped[0]).toMatchObject({ names: ["Ana Pérez"], vehicles: [{ plate: "BBCC12" }, { plate: "ZZZZ99" }] });
    expect(grouped[1]).toMatchObject({ names: [], vehicles: [] });
    expect(matchesSearch(plateSearchText(grouped[0]), searchWords("bbcc12"))).toBe(true);
    expect(matchesSearch(plateSearchText(grouped[1]), searchWords("pérez"))).toBe(false);
  });
});

describe("isUnitHolder", () => {
  it("propietario, cónyuge y arrendatario son titulares; un residente no", () => {
    expect(isUnitHolder("owner")).toBe(true);
    expect(isUnitHolder("owner_spouse")).toBe(true);
    expect(isUnitHolder("tenant")).toBe(true);
    expect(isUnitHolder("other")).toBe(false);
    expect(isUnitHolder(undefined)).toBe(false);
  });
});

describe("parseOwnPhone", () => {
  it("normaliza el celular", () => {
    expect(parseOwnPhone("+56 912345678")).toEqual({ ok: true, phone: "9 1234 5678" });
  });

  it("no lo deja vacío ni con otro largo", () => {
    expect(parseOwnPhone("  ")).toEqual({ ok: false, message: "Este campo es requerido" });
    expect(parseOwnPhone("1234")).toMatchObject({ ok: false });
  });
});

describe("ingreso seguro", () => {
  it("redacta qué tiene la persona", () => {
    expect(secureLoginText({ totp: true, passkeys: 2 })).toBe("app de códigos y 2 passkeys");
    expect(secureLoginText({ totp: false, passkeys: 1 })).toBe("1 passkey");
    expect(secureLoginText({ totp: true, passkeys: 0 })).toBe("app de códigos");
    expect(secureLoginText({ totp: false, passkeys: 0 })).toBeUndefined();
  });

  it("avisa cuántas personas dejarán de usar la opción al apagarla", () => {
    expect(secureLoginOffNotice("loginTotp", { totp: 3, passkeys: 0 })).toMatch(
      /^3 personas la usan: .*del correo\. .*¿Apagarla\?$/,
    );
    expect(secureLoginOffNotice("loginTotp", { totp: 1, passkeys: 0 })).toMatch(/^1 persona la usa:/);
    expect(secureLoginOffNotice("loginTotp", { totp: 0, passkeys: 5 })).toBe(
      "Nadie usa la app de códigos todavía. ¿Apagarla?",
    );
    expect(secureLoginOffNotice("loginPasskey", { totp: 0, passkeys: 2 })).toMatch(
      /^2 personas tienen passkey: volverán/,
    );
    expect(secureLoginOffNotice("loginPasskey", { totp: 4, passkeys: 0 })).toBe(
      "Nadie tiene una passkey todavía. ¿Apagarla?",
    );
  });

  it("la administración restablece a los vecinos; el super administrador, a todos; nadie a sí mismo", () => {
    const admin = { id: "a", role: "admin" as const };
    const superadmin = { id: "s", role: "superadmin" as const };
    expect(canResetSecureLogin(admin, { id: "v", role: "resident" })).toBe(true);
    expect(canResetSecureLogin(admin, { id: "c", role: "committee" })).toBe(true);
    expect(canResetSecureLogin(admin, { id: "k", role: "concierge" })).toBe(false);
    expect(canResetSecureLogin(admin, { id: "a2", role: "admin" })).toBe(false);
    expect(canResetSecureLogin(superadmin, { id: "k", role: "concierge" })).toBe(true);
    expect(canResetSecureLogin(superadmin, superadmin)).toBe(false);
    expect(canResetSecureLogin({ id: "x", role: "committee" }, { id: "v", role: "resident" })).toBe(false);
  });

  it("la vivienda se marca bloqueada solo si todas sus personas activas lo están", () => {
    const people = [{ id: "propietario" }, { id: "conyuge" }];
    expect(unitFullyBlocked(people, ["propietario"])).toBe(false);
    expect(unitFullyBlocked(people, ["propietario", "conyuge"])).toBe(true);
    expect(unitFullyBlocked([], ["propietario"])).toBe(false);
  });

  it("solo el super administrador bloquea, solo a vecinos y nunca a sí mismo", () => {
    const superadmin = { id: "s", role: "superadmin" as const };
    expect(canBlock(superadmin, { id: "c", role: "committee" })).toBe(true);
    expect(canBlock(superadmin, { id: "e", role: "events" })).toBe(true);
    expect(canBlock(superadmin, { id: "v", role: "resident" })).toBe(true);
    expect(canBlock(superadmin, { id: "a", role: "admin" })).toBe(false);
    expect(canBlock(superadmin, { id: "k", role: "concierge" })).toBe(false);
    expect(canBlock(superadmin, superadmin)).toBe(false);
    expect(canBlock({ id: "a", role: "admin" }, { id: "c", role: "committee" })).toBe(false);
    expect(canBlock({ id: "c", role: "committee" }, { id: "v", role: "resident" })).toBe(false);
  });
});

describe("movesHousehold", () => {
  it("lo de la casa se va con un titular, salvo el dueño si el arrendatario se queda", () => {
    expect(movesHousehold("tenant", ["owner"])).toBe(true);
    expect(movesHousehold("owner", ["owner_spouse", "other"])).toBe(true);
    expect(movesHousehold("owner", ["tenant"])).toBe(false);
    expect(movesHousehold("other", [])).toBe(false);
  });
});

describe("householdDeparture", () => {
  it("salen con el arrendatario, con el dueño que vivía ahí o con la última persona", () => {
    expect(householdDeparture("tenant", ["owner", "other"])).toBe("leaves");
    expect(householdDeparture("owner", ["other"])).toBe("leaves");
    expect(householdDeparture("other", [])).toBe("leaves");
  });

  it("se quedan si se va un familiar, o el dueño de una casa que sigue arrendada", () => {
    expect(householdDeparture("other", ["tenant"])).toBe("stays");
    expect(householdDeparture("owner", ["tenant"])).toBe("stays");
  });

  it("con otro titular no se sabe si es su pareja o quien llega: se pregunta", () => {
    expect(householdDeparture("tenant", ["tenant", "owner"])).toBe("ask");
    expect(householdDeparture("owner", ["owner_spouse"])).toBe("ask");
    expect(householdDeparture("owner", ["owner"])).toBe("ask");
  });

  it("cuenta lo que hay en la casa", () => {
    expect(householdText(1, 2)).toBe("1 vehículo y 2 mascotas");
    expect(householdText(0, 1)).toBe("1 mascota");
    expect(householdText(0, 0)).toBe("");
  });
});
