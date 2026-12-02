import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AuditList, type AuditItem } from "./AuditList";

const item: AuditItem = {
  id: "1",
  actor: "Ana Pérez (Administración)",
  sentence: "borró la patente",
  target: "BBCC-12 · Casa 7",
  when: "Hoy, 10:15",
  tone: "deleted",
  toneLabel: "Borró",
  changes: [
    { field: "Patente", before: "BBCC-12" },
    { field: "Perfil", before: "Vecino", after: "Comité" },
  ],
};

describe("AuditList", () => {
  it("dice quién hizo qué, sobre qué y cuándo", () => {
    render(<AuditList items={[item]} emptyText="Sin cambios." />);
    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("Ana Pérez (Administración) borró la patente BBCC-12 · Casa 7");
    expect(within(row).getByText("Hoy, 10:15")).toBeInTheDocument();
    expect(within(row).getByText("Borró")).toBeInTheDocument();
  });

  it("al desplegar, muestra cada campo con su valor anterior y el nuevo", () => {
    render(<AuditList items={[item]} emptyText="Sin cambios." />);
    fireEvent.click(screen.getByText("Ver cambios (2)"));
    expect(screen.getByText("Perfil").nextElementSibling).toHaveTextContent("Vecino → Comité");
    expect(screen.getByText("Patente").nextElementSibling).toHaveTextContent("BBCC-12");
  });

  it("sin cambios muestra el texto vacío", () => {
    render(<AuditList items={[]} emptyText="Sin cambios." />);
    expect(screen.getByText("Sin cambios.")).toBeInTheDocument();
  });
});
