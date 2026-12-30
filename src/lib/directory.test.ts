import { describe, expect, it } from "vitest";
import {
  administrationEmail,
  boothPhone,
  committeeEmail,
  directoryAccess,
  parseBankAccount,
  parseContact,
  parseContactBasics,
  parseLink,
  parseNoteText,
} from "./directory";

const committeeGrants = ["communityCommitteeEdits"] as const;

describe("directoryAccess", () => {
  it("la administración y el super administrador editan todo", () => {
    expect(directoryAccess({ role: "admin" })).toBe("full");
    expect(directoryAccess({ role: "superadmin" })).toBe("full");
  });

  it("el comité solo lo simple, y solo si la administración lo habilitó", () => {
    expect(directoryAccess({ role: "committee" })).toBeNull();
    expect(directoryAccess({ role: "committee", committeeGrants })).toBe("basic");
  });

  it("nadie más", () => {
    for (const role of ["resident", "events", "concierge"] as const) {
      expect(directoryAccess({ role, committeeGrants })).toBeNull();
    }
  });
});

describe("committeeEmail", () => {
  it("es el correo del grupo con clave committee", () => {
    const directory = {
      groups: [
        { id: "1", title: "Administración", email: "adm@example.com", contacts: [] },
        { id: "2", key: "committee", title: "Comité", email: "comite@example.com", contacts: [] },
      ],
      links: [],
      notes: [],
    };
    expect(committeeEmail(directory)).toBe("comite@example.com");
    expect(committeeEmail({ ...directory, groups: [directory.groups[0]] })).toBeNull();
  });
});

describe("validación", () => {
  it("normaliza un contacto y deja vacíos como undefined", () => {
    const parsed = parseContact({
      name: "  Ana Demo ",
      role: "",
      unitLabel: "Casa 1",
      phone: "912345678",
      email: "ANA@Example.com",
    });
    expect(parsed).toEqual({
      ok: true,
      input: {
        name: "Ana Demo",
        role: undefined,
        unitLabel: "Casa 1",
        phone: "9 1234 5678",
        email: "ana@example.com",
      },
    });
  });

  it("marca el campo con error", () => {
    const parsed = parseContactBasics({ role: "", unitLabel: "", phone: "123" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.fieldErrors.phone).toMatch(/9 dígitos/);
  });

  it("solo enlaces https", () => {
    expect(parseLink({ label: "Reglamento", url: "http://example.com", description: "" }).ok).toBe(false);
    expect(parseLink({ label: "Reglamento", url: "https://example.com/r", description: "" }).ok).toBe(true);
  });

  it("la información útil no queda vacía", () => {
    expect(parseNoteText({ text: "   " }).ok).toBe(false);
  });

  it("la cuenta bancaria exige un RUT válido y lo formatea", () => {
    const fields = { holder: "Condominio", bank: "Banco", accountType: "Corriente", accountNumber: "123" };
    expect(parseBankAccount({ ...fields, taxId: "11.111.111-2" }).ok).toBe(false);
    const parsed = parseBankAccount({ ...fields, taxId: "111111111" });
    expect(parsed.ok && parsed.input.taxId).toBe("11.111.111-1");
  });
});

describe("administrationEmail", () => {
  it("es el del grupo o, si no tiene, el de su primer contacto con correo", () => {
    const contacts = [
      { id: "1", name: "Ana" },
      { id: "2", name: "Luis", email: "luis@example.com" },
    ];
    const group = { id: "1", key: "administration", title: "Administración", contacts };
    const directory = { groups: [group], links: [], notes: [] };
    expect(administrationEmail(directory)).toBe("luis@example.com");
    expect(administrationEmail({ ...directory, groups: [{ ...group, email: "adm@example.com" }] })).toBe(
      "adm@example.com",
    );
    expect(administrationEmail({ ...directory, groups: [] })).toBeNull();
  });
});

describe("boothPhone", () => {
  it("es el del grupo de la caseta o el de su primer contacto; sin ninguno, null", () => {
    const group = {
      id: "1",
      key: "concierge",
      title: "Conserjería",
      contacts: [{ id: "1", name: "Turno", phone: "2" }],
    };
    const directory = { groups: [group], links: [], notes: [] };
    expect(boothPhone(directory)).toBe("2");
    expect(boothPhone({ ...directory, groups: [{ ...group, phone: "1" }] })).toBe("1");
    expect(boothPhone({ ...directory, groups: [] })).toBeNull();
  });
});
