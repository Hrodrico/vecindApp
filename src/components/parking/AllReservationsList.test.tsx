import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AllReservationsList, type AllReservationsItem } from "./AllReservationsList";

const items: AllReservationsItem[] = [
  { id: "a", spotLabel: "Estac. 3", unitLabel: "Casa 5", residentName: "Ana Demo", rangeLabel: "Hoy, 10:00 – 12:00", status: "ongoing" },
  { id: "b", spotLabel: "Estac. 4", unitLabel: "Casa 6", residentName: "Juan Demo", rangeLabel: "Hoy, 08:00 – 09:00", status: "finished" },
];

describe("AllReservationsList", () => {
  it("muestra estacionamiento, vivienda, residente, horario y estado", () => {
    render(<AllReservationsList items={items} emptyText="Sin reservas" />);
    const [first, second] = screen.getAllByRole("listitem");
    expect(first).toHaveTextContent("Estac. 3 · Casa 5");
    expect(within(first).getByText("Ana Demo")).toBeInTheDocument();
    expect(within(first).getByText("En curso")).toBeInTheDocument();
    expect(second).toHaveAttribute("data-status", "finished");
  });

  it("muestra el texto vacío sin reservas", () => {
    render(<AllReservationsList items={[]} emptyText="Sin reservas" />);
    expect(screen.getByText("Sin reservas")).toBeInTheDocument();
  });
});
