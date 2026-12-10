import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SpotGrid, type SpotGridItem } from "./SpotGrid";

const items: SpotGridItem[] = [
  { id: "1", shortLabel: "1", label: "Estacionamiento 1", accessible: true, occupied: false },
  { id: "2", shortLabel: "2", label: "Estacionamiento 2", occupied: true, detail: ["Hasta 18:00", "Casa 5"] },
];

describe("SpotGrid", () => {
  it("muestra el estado y el detalle de cada estacionamiento", () => {
    render(<SpotGrid items={items} />);
    const [free, occupied] = screen.getAllByRole("listitem");
    expect(free).toHaveAttribute("data-state", "free");
    expect(within(free).getByText("Libre")).toBeInTheDocument();
    expect(occupied).toHaveAttribute("data-state", "occupied");
    expect(within(occupied).getByText("Hasta 18:00")).toBeInTheDocument();
    expect(within(occupied).getByText("Casa 5")).toBeInTheDocument();
  });

  it("resume cuántos están libres y ocupados", () => {
    render(<SpotGrid items={items} />);
    expect(screen.getByText(/libre ·/)).toHaveTextContent("1 libre · 1 ocupado");
  });

  it("anuncia a lectores de pantalla el nombre y si es accesible", () => {
    render(<SpotGrid items={items} />);
    const [free] = screen.getAllByRole("listitem");
    expect(free).toHaveTextContent("Estacionamiento 1:");
    expect(free).toHaveTextContent("para personas con discapacidad");
  });
});
