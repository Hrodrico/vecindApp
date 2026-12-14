import { describe, expect, it } from "vitest";
import type { AuditEntry } from "@/types/content";
import { auditChanges, auditSentence, auditTarget, parseAuditParams, type AuditContext } from "./audit";

const context: AuditContext = {
  units: new Map([
    ["u7", "Casa 7"],
    ["u14", "Casa 14"],
  ]),
  people: new Map([["p1", "Ana Pérez"]]),
  spots: new Map([["3", "Estacionamiento 3"]]),
  toggles: new Map([
    ["loginTotp", "App de códigos"],
    ["wall", "Muro"],
  ]),
  now: new Date("2026-12-02T15:00:00Z"),
  locale: "es-CL",
  timeZone: "America/Santiago",
};

const entry = (over: Partial<AuditEntry>): AuditEntry => ({
  id: "1",
  table: "vehicles",
  action: "DELETE",
  createdAt: "2026-12-02T14:00:00Z",
  ...over,
});

describe("auditSentence y auditTarget", () => {
  it("redacta el visto bueno y la baja de una visita frecuente, con su relación y estado legibles", () => {
    const approved = entry({
      table: "frequent_visitors",
      action: "UPDATE",
      oldData: { first_name: "Ana", last_name: "Pérez", unit_id: "u14", status: "pending", relation: "family" },
      newData: { first_name: "Ana", last_name: "Pérez", unit_id: "u14", status: "approved", relation: "family" },
    });
    expect(auditSentence(approved)).toBe("aprobó la visita frecuente");
    expect(auditTarget(approved, context)).toBe("Ana Pérez · Casa 14");
    expect(auditChanges(approved, context)).toEqual([{ field: "Estado", before: "Por aprobar", after: "Aprobada" }]);
    const removed = entry({
      table: "frequent_visitors",
      action: "UPDATE",
      oldData: { status: "approved" },
      newData: { status: "removed" },
    });
    expect(auditSentence(removed)).toBe("dio de baja la visita frecuente");
  });

  it("redacta el bloqueo y el desbloqueo con el nombre de la persona", () => {
    const blocked = entry({ table: "blocked_people", action: "INSERT", newData: { person_id: "p1" } });
    expect(auditSentence(blocked)).toBe("bloqueó a");
    expect(auditTarget(blocked, context)).toBe("Ana Pérez");
    const unblocked = entry({ table: "blocked_people", action: "DELETE", oldData: { person_id: "p1" } });
    expect(auditSentence(unblocked)).toBe("desbloqueó a");
  });

  it("redacta la revisión de un reemplazo en conserjería y nombra al conserje de cada visita", () => {
    const approved = entry({
      table: "concierges",
      action: "UPDATE",
      oldData: { first_name: "Pedro", last_name: "Rojas", status: "pending" },
      newData: { first_name: "Pedro", last_name: "Rojas", status: "approved" },
    });
    expect(auditSentence(approved)).toBe("aprobó al conserje");
    expect(auditTarget(approved, context)).toBe("Pedro Rojas");
    expect(auditChanges(approved, context)).toEqual([{ field: "Estado", before: "Pendiente", after: "Aprobado" }]);
    expect(
      auditSentence(
        entry({
          table: "concierges",
          action: "UPDATE",
          oldData: { status: "approved" },
          newData: { status: "inactive" },
        }),
      ),
    ).toBe("dio de baja al conserje");
    const exit = entry({
      table: "visitor_entries",
      action: "UPDATE",
      oldData: { exit_concierge_id: null },
      newData: { exit_concierge_id: "c1" },
    });
    expect(auditChanges(exit, { ...context, concierges: new Map([["c1", "Ana Soto"]]) })).toEqual([
      { field: "Conserje de la salida", before: "—", after: "Ana Soto" },
    ]);
  });

  it("redacta qué se hizo y sobre qué registro, con nombres y no ids", () => {
    const deleted = entry({ oldData: { id: "v1", unit_id: "u7", plate: "BBCC12" } });
    expect(auditSentence(deleted)).toBe("borró la patente");
    expect(auditTarget(deleted, context)).toBe("BBCC-12 · Casa 7");
  });

  it("usa un verbo más claro para cancelar, dar de baja o registrar una salida", () => {
    expect(
      auditSentence(
        entry({
          table: "parking_reservations",
          action: "UPDATE",
          oldData: { cancelled_at: null },
          newData: { cancelled_at: "2026-12-02T14:00:00Z" },
        }),
      ),
    ).toBe("canceló la reserva");
    expect(
      auditSentence(
        entry({ table: "people", action: "UPDATE", oldData: { active: true }, newData: { active: false } }),
      ),
    ).toBe("dio de baja a la persona");
    expect(
      auditSentence(
        entry({
          table: "visitor_entries",
          action: "UPDATE",
          oldData: { exited_at: null },
          newData: { exited_at: "x" },
        }),
      ),
    ).toBe("registró la salida de");
  });

  it("una persona en una vivienda se muestra con su nombre y su casa", () => {
    expect(
      auditTarget(
        entry({ table: "unit_members", action: "INSERT", newData: { person_id: "p1", unit_id: "u14" } }),
        context,
      ),
    ).toBe("Ana Pérez · Casa 14");
  });
});

describe("auditChanges", () => {
  it("en una edición, solo lo que cambió, legible (perfil, vivienda) y sin campos internos", () => {
    const changes = auditChanges(
      entry({
        table: "people",
        action: "UPDATE",
        oldData: { id: "p1", full_name: "Ana Pérez", role: "resident", phone: null, updated_at: "a" },
        newData: { id: "p1", full_name: "Ana Pérez", role: "committee", phone: "+56 9 1234 5678", updated_at: "b" },
      }),
      context,
    );
    expect(changes).toEqual([
      { field: "Perfil", before: "Vecino", after: "Comité" },
      { field: "Teléfono", before: "—", after: "+56 9 1234 5678" },
    ]);
  });

  it("al borrar, muestra lo que había (vivienda por su nombre)", () => {
    expect(auditChanges(entry({ oldData: { id: "v1", unit_id: "u7", plate: "BBCC12" } }), context)).toEqual([
      { field: "Vivienda", before: "Casa 7" },
      { field: "Patente", before: "BBCC-12" },
    ]);
  });
});

describe("parseAuditParams", () => {
  it("por defecto muestra lo editado y borrado; ignora valores desconocidos", () => {
    expect(parseAuditParams({})).toEqual({ filter: "changes", area: undefined });
    expect(parseAuditParams({ accion: "todo", area: "estacionamientos" })).toEqual({ filter: "all", area: "parking" });
    expect(parseAuditParams({ accion: "x", area: "y" })).toEqual({ filter: "changes", area: undefined });
  });
});

describe("ingreso seguro restablecido", () => {
  it("se lee como una acción sobre la persona", () => {
    const reset = entry({
      table: "secure_login",
      action: "DELETE",
      oldData: { full_name: "Ana Pérez", totp: true, passkeys: 1 },
    });
    expect(auditSentence(reset)).toBe("restableció el ingreso seguro de");
    expect(auditTarget(reset, context)).toBe("Ana Pérez");
  });
});

describe("interruptores de Administración", () => {
  const settings = (oldData: Record<string, unknown>, newData: Record<string, unknown>) =>
    entry({ table: "community_settings", action: "UPDATE", oldData, newData });

  it("encender una opción que parte apagada se lee con su nombre", () => {
    const on = settings({ enabled_toggles: [] }, { enabled_toggles: ["loginTotp"] });
    expect(auditSentence(on)).toBe("encendió");
    expect(auditTarget(on, context)).toBe("App de códigos");
    expect(auditChanges(on, context)).toEqual([{ field: "Opciones encendidas", before: "—", after: "App de códigos" }]);
  });

  it("apagar se lee igual, sea una opción o un módulo", () => {
    const totp = settings({ enabled_toggles: ["loginTotp"] }, { enabled_toggles: [] });
    expect(auditSentence(totp)).toBe("apagó");
    expect(auditTarget(totp, context)).toBe("App de códigos");
    const wall = settings({ disabled_toggles: [] }, { disabled_toggles: ["wall"] });
    expect(auditSentence(wall)).toBe("apagó");
    expect(auditTarget(wall, context)).toBe("Muro");
  });

  it("cambiar el plan no se confunde con encender o apagar", () => {
    const added = settings({ plan_toggles: [] }, { plan_toggles: ["wall"] });
    expect(auditSentence(added)).toBe("contrató");
    expect(auditTarget(added, context)).toBe("Muro");
    const removed = settings(
      { plan_toggles: ["wall"], disabled_toggles: [] },
      { plan_toggles: [], disabled_toggles: ["wall"] },
    );
    expect(auditSentence(removed)).toBe("quitó del plan");
    expect(auditTarget(removed, context)).toBe("Muro");
  });

  it("nombrar o quitar a un responsable del comité se lee con su nombre", () => {
    const change = (responsible: boolean) =>
      entry({
        table: "people",
        action: "UPDATE",
        oldData: { full_name: "Ana Pérez", role: "committee", committee_responsible: !responsible },
        newData: { full_name: "Ana Pérez", role: "committee", committee_responsible: responsible },
      });
    expect(auditSentence(change(true))).toBe("nombró responsable del comité a");
    expect(auditSentence(change(false))).toBe("quitó como responsable del comité a");
    expect(auditTarget(change(true), context)).toBe("Ana Pérez");
  });

  it("otro cambio de la configuración sigue siendo una edición", () => {
    const other = settings({ audit_retention_months: 24 }, { audit_retention_months: 12 });
    expect(auditSentence(other)).toBe("editó la configuración");
    expect(auditTarget(other, context)).toBe("");
    // * Los plazos de conservación se leen con su nombre.
    expect(auditChanges(other, context)).toEqual([
      { field: "Plazo de la auditoría (meses)", before: "24", after: "12" },
    ]);
  });
});
