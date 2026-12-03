import { describe, expect, it } from "vitest";
import type { PersonFormFields } from "@/lib/residents";
import type { Person } from "@/types/content";
import { activeStaff, committeeMembers, inactiveStaff, parseStaff, signInStatus } from "./staff";

const person = (over: Partial<Person>): Person => ({
  id: "p",
  name: "Persona",
  role: "resident",
  active: true,
  memberships: [],
  ...over,
});

const people: Person[] = [
  person({ id: "vecino", name: "Vecino", role: "resident", memberships: [{ unitId: "u1", relation: "owner" }] }),
  person({ id: "super", name: "Super", role: "superadmin" }),
  person({ id: "admin-b", name: "Beatriz", role: "admin" }),
  person({ id: "admin-a", name: "Andrés", role: "admin" }),
  person({ id: "conserje", name: "Zoe", role: "concierge" }),
  person({ id: "baja", name: "Ex conserje", role: "concierge", active: false }),
  person({ id: "comite", name: "Carla", role: "committee", memberships: [{ unitId: "u2", relation: "owner" }] }),
  person({ id: "eventos", name: "Eva", role: "events", memberships: [{ unitId: "u3", relation: "owner" }] }),
  person({ id: "comite-baja", name: "Ex comité", role: "committee", active: false }),
];

const fields = (over: Partial<PersonFormFields> = {}): PersonFormFields => ({
  name: "Nueva conserje",
  email: "nueva@demo.invalid",
  phone: "",
  rut: "",
  foreignDocument: "",
  role: "concierge",
  ...over,
});

const superadmin = { id: "super", role: "superadmin" as const };

describe("staff", () => {
  it("agrupa al personal activo por perfil y nombre, sin vecinos", () => {
    expect(activeStaff(people).map((p) => p.id)).toEqual(["conserje", "admin-a", "admin-b", "super"]);
  });

  it("deja aparte al personal dado de baja", () => {
    expect(inactiveStaff(people).map((p) => p.id)).toEqual(["baja"]);
  });

  it("lista al comité y al encargado de eventos activos", () => {
    expect(committeeMembers(people).map((p) => p.id)).toEqual(["comite", "eventos"]);
  });

  it("dice si ya ingresó, si aún no o si no puede (sin correo)", () => {
    const at = "2026-12-02T21:14:00.000Z";
    expect(signInStatus({ id: "a", email: "a@demo.invalid" }, { a: at })).toEqual({
      kind: "signed-in",
      at: new Date(at),
    });
    expect(signInStatus({ id: "a", email: "a@demo.invalid" }, {})).toEqual({ kind: "never" });
    expect(signInStatus({ id: "a" }, {})).toEqual({ kind: "no-email" });
  });

  describe("parseStaff", () => {
    it("el super administrador agrega conserjería o administración", () => {
      expect(parseStaff(fields(), superadmin).ok).toBe(true);
      expect(parseStaff(fields({ role: "admin" }), superadmin).ok).toBe(true);
    });

    it("no agrega otro super administrador ni perfiles de vecinos", () => {
      for (const role of ["superadmin", "resident", "committee"]) {
        const parsed = parseStaff(fields({ role }), superadmin);
        expect(parsed.ok).toBe(false);
        if (!parsed.ok) expect(parsed.fieldErrors.role).toBe("No puedes asignar ese perfil.");
      }
    });

    it("solo el super administrador agrega personal", () => {
      expect(parseStaff(fields(), { id: "admin-a", role: "admin" }).ok).toBe(false);
    });

    it("cambia el perfil entre personal, pero nunca el propio", () => {
      expect(parseStaff(fields({ role: "admin" }), superadmin, { id: "conserje", role: "concierge" }).ok).toBe(true);
      expect(parseStaff(fields({ role: "resident" }), superadmin, { id: "conserje", role: "concierge" }).ok).toBe(
        false,
      );
      expect(parseStaff(fields({ role: "superadmin" }), superadmin, { id: "conserje", role: "concierge" }).ok).toBe(
        false,
      );
      expect(parseStaff(fields({ role: "admin" }), superadmin, { id: "otro", role: "superadmin" }).ok).toBe(false);
      expect(parseStaff(fields({ role: "superadmin" }), superadmin, superadmin).ok).toBe(true);
      expect(parseStaff(fields({ role: "admin" }), superadmin, superadmin).ok).toBe(false);
    });

    it("valida los datos como cualquier persona", () => {
      const parsed = parseStaff(fields({ email: "no-es-correo" }), superadmin);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.fieldErrors.email).toBeDefined();
    });
  });
});
