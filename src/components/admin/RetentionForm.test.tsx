import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RetentionForm } from "./RetentionForm";

const items = [
  {
    name: "visitors",
    label: "Registro de visitas",
    description: "Ingresos y salidas.",
    months: 18,
    options: [12, 18, 24],
  },
  { name: "audit", label: "Auditoría", description: "Quién cambió qué.", months: 24, options: [12, 18, 24] },
];

describe("RetentionForm", () => {
  it("muestra cada plazo con su valor y qué se borra", () => {
    render(<RetentionForm items={items} action={async () => idleState} />);
    expect(screen.getByLabelText("Registro de visitas")).toHaveValue("18");
    expect(screen.getByLabelText("Auditoría")).toHaveValue("24");
    expect(screen.getByLabelText("Auditoría")).toHaveAccessibleDescription("Quién cambió qué.");
    expect(screen.getAllByRole("option", { name: "12 meses" })).toHaveLength(2);
    // * Sin cambios no hay nada que guardar.
    expect(screen.getByRole("button", { name: "Guardar plazos" })).toHaveAttribute("aria-disabled", "true");
  });
});

const idleState = { status: "idle" } as const;
