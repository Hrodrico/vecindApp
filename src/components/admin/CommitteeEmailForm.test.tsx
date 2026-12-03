import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommitteeEmailForm } from "./CommitteeEmailForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

describe("CommitteeEmailForm", () => {
  it("muestra el correo guardado sin aviso", () => {
    render(<CommitteeEmailForm email="comite@example.com" copyEnabled action={vi.fn()} />);
    expect(screen.getByLabelText("Correo del comité")).toHaveValue("comite@example.com");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("avisa si la copia está encendida y falta el correo", () => {
    render(<CommitteeEmailForm email={null} copyEnabled action={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("falta el correo");
  });

  it("no avisa si la copia está apagada", () => {
    render(<CommitteeEmailForm email={null} copyEnabled={false} action={vi.fn()} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
