import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommitteeEmailForm } from "./CommitteeEmailForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

describe("CommitteeEmailForm", () => {
  it("muestra el correo guardado sin aviso", () => {
    render(<CommitteeEmailForm email="comite@example.com" copyEnabled action={vi.fn()} />);
    expect(screen.getByLabelText("Correo del comité")).toHaveValue("comite@example.com");
    expect(screen.queryByText(/falta el correo/)).not.toBeInTheDocument();
  });

  it("avisa si la copia está encendida y falta el correo", () => {
    render(<CommitteeEmailForm email={null} copyEnabled action={vi.fn()} />);
    expect(screen.getByText(/falta el correo/)).toBeInTheDocument();
  });

  it("no avisa si la copia está apagada", () => {
    render(<CommitteeEmailForm email={null} copyEnabled={false} action={vi.fn()} />);
    expect(screen.queryByText(/falta el correo/)).not.toBeInTheDocument();
  });
});
