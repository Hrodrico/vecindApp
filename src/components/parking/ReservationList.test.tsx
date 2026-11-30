import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReservationList, type ReservationListItem } from "./ReservationList";

const items: ReservationListItem[] = [
  { id: "a", spotLabel: "Estacionamiento 3", rangeLabel: "Hoy, 12:00 – 14:00", ongoing: true },
  { id: "b", spotLabel: "Estacionamiento 4", rangeLabel: "Mañana, 18:00 – 20:00", ongoing: false },
];

describe("ReservationList", () => {
  it("muestra el texto vacío sin reservas", () => {
    render(<ReservationList items={[]} emptyText="Sin reservas." />);
    expect(screen.getByText("Sin reservas.")).toBeInTheDocument();
  });

  it("ofrece liberar las reservas en curso y cancelar las futuras", () => {
    render(<ReservationList items={items} emptyText="" cancelAction={vi.fn()} />);
    expect(screen.getByRole("button", { name: /^Liberar Estacionamiento 3/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Cancelar Estacionamiento 4/ })).toBeInTheDocument();
    expect(screen.getByText("En curso")).toBeInTheDocument();
  });

  it("sin acción de cancelar es solo de lectura", () => {
    render(<ReservationList items={items} emptyText="" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
