import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RentalStatus } from "./RentalStatus";

const props = {
  unitId: "u14",
  unitLabel: "Casa 14",
  rented: false,
  hasTenant: false,
  things: "1 vehículo y 2 mascotas",
  family: ["Hijo Demo", "Nieta Demo"],
  action: vi.fn(async () => ({ status: "success" as const, message: "Listo." })),
};

describe("RentalStatus", () => {
  it("antes de marcarla como arrendada dice qué sale de la casa", () => {
    render(<RentalStatus {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Marcar como arrendada" }));
    expect(screen.getByText(/Salen de la casa 1 vehículo y 2 mascotas/)).toBeInTheDocument();
    expect(screen.getByText(/También se dan de baja Hijo Demo y Nieta Demo\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sí, marcar como arrendada" })).toBeInTheDocument();
  });

  it("el foco pasa a la confirmación y, al cancelar, vuelve al botón", () => {
    render(<RentalStatus {...props} />);
    const opener = screen.getByRole("button", { name: "Marcar como arrendada" });
    fireEvent.click(opener);
    expect(screen.getByRole("group", { name: "Confirmar el cambio" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("vacía sigue arrendada y se puede quitar la marca; con un arrendatario, no", () => {
    const { rerender } = render(<RentalStatus {...props} rented />);
    expect(screen.getByText(/sin arrendatario por ahora/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ya no se arrienda" })).toBeInTheDocument();
    rerender(<RentalStatus {...props} rented hasTenant />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
