import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RetentionForm } from "./RetentionForm";

const items = [
  { name: "visitors", label: "Registro de visitas", description: "Ingresos y salidas.", months: 18 },
  { name: "audit", label: "Auditoría", description: "Quién cambió qué.", months: 24 },
];

describe("RetentionForm", () => {
  it("muestra cada plazo con su valor y qué se borra", () => {
    render(<RetentionForm items={items} options={[12, 18, 24]} action={async () => idleState} />);
    expect(screen.getByLabelText("Registro de visitas")).toHaveValue("18");
    expect(screen.getByLabelText("Auditoría")).toHaveValue("24");
    expect(screen.getByLabelText("Auditoría")).toHaveAccessibleDescription("Quién cambió qué.");
    expect(screen.getAllByRole("option", { name: "12 meses" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Guardar plazos" })).toBeEnabled();
  });
});

const idleState = { status: "idle" } as const;
