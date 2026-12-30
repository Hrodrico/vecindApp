import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SpotGrid, type SpotGridItem } from "./SpotGrid";

const items: SpotGridItem[] = [
  { id: "1", shortLabel: "1", label: "Estacionamiento 1", accessible: true, state: "free" },
  { id: "2", shortLabel: "2", label: "Estacionamiento 2", state: "occupied", detail: ["Hasta 18:00", "Casa 5"] },
];

describe("SpotGrid", () => {
  it("muestra el estado y el detalle de cada estacionamiento", () => {
    render(<SpotGrid items={items} />);
    const [free, occupied] = screen.getAllByRole("listitem");
    expect(free).toHaveAttribute("data-state", "free");
    expect(within(free).getByText("Libre")).toBeInTheDocument();
    expect(occupied).toHaveAttribute("data-state", "occupied");
    expect(within(occupied).getByText("Hasta 18:00")).toBeInTheDocument();
    expect(occupied).toHaveTextContent("Casa 5");
  });

  it("marca con su texto el libre que se ocupa pronto (el color nunca va solo)", () => {
    render(
      <SpotGrid
        items={[{ id: "3", shortLabel: "3", label: "Estacionamiento 3", state: "soon", detail: ["Próxima: 10:30"] }]}
      />,
    );
    const [soon] = screen.getAllByRole("listitem");
    expect(soon).toHaveAttribute("data-state", "soon");
    expect(within(soon).getByText("Se ocupa pronto")).toBeInTheDocument();
    expect(screen.getByText(/libres? ·/)).toHaveTextContent("0 libres · 1 se ocupa pronto · 0 ocupados");
  });

  it("el libre para personas con discapacidad va en azul; ocupado, sigue el semáforo", () => {
    render(
      <SpotGrid items={[items[0], { ...items[0], id: "2", state: "occupied" }, { ...items[1], state: "free" }]} />,
    );
    const [accessible, taken, free] = screen.getAllByRole("listitem");
    expect(accessible).toHaveClass("bg-accessible/8");
    expect(within(accessible).getByText("Libre")).toBeInTheDocument();
    expect(taken).toHaveClass("bg-danger/8");
    expect(free).toHaveClass("bg-success/8");
  });

  it("resume cuántos están libres y ocupados", () => {
    render(<SpotGrid items={items} />);
    expect(screen.getByText(/libre ·/)).toHaveTextContent("1 libre · 1 ocupado");
  });

  it("cuenta aparte los que se ocupan pronto, sin sumarlos a los libres", () => {
    const soon: SpotGridItem = { id: "3", shortLabel: "3", label: "Estacionamiento 3", state: "soon" };
    render(<SpotGrid items={[...items, soon, { ...soon, id: "4", shortLabel: "4" }]} />);
    expect(screen.getByText(/libre ·/)).toHaveTextContent("1 libre · 2 se ocupan pronto · 1 ocupado");
  });

  it("anuncia a lectores de pantalla el nombre y si es accesible", () => {
    render(<SpotGrid items={items} />);
    const [free] = screen.getAllByRole("listitem");
    expect(free).toHaveTextContent("Estacionamiento 1:");
    expect(free).toHaveTextContent("para personas con discapacidad");
  });
});
