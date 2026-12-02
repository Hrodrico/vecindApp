import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MaintenanceStatusForm } from "./MaintenanceStatusForm";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const options = [
  { value: "in_progress", label: "En progreso" },
  { value: "resolved", label: "Resuelta" },
];

describe("MaintenanceStatusForm", () => {
  it("ofrece solo los estados permitidos y pide proveedor y costo solo al resolver", () => {
    render(<MaintenanceStatusForm requestId="m1" statusOptions={options} assignee="Conserjería" action={vi.fn()} />);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["En progreso", "Resuelta"]);
    expect(screen.getByLabelText(/^Responsable/)).toHaveValue("Conserjería");
    expect(screen.queryByLabelText(/^Costo en pesos/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nuevo estado"), { target: { value: "resolved" } });
    expect(screen.getByLabelText(/^Proveedor/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Costo en pesos/)).toBeInTheDocument();
  });
});
