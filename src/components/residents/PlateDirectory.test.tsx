import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PlateDirectory, type PlateUnitItem } from "./PlateDirectory";

const items: PlateUnitItem[] = [
  {
    id: "u1",
    label: "Casa 1",
    names: ["Ana Pérez"],
    plates: [{ value: "v1", label: "BBCC-12" }],
    searchText: "casa 1 ana perez bbcc12",
  },
  { id: "u2", label: "Casa 2", names: [], plates: [], searchText: "casa 2" },
];

describe("PlateDirectory", () => {
  it("muestra cada vivienda con nombres cortos y patentes, sin datos de contacto", () => {
    render(<PlateDirectory items={items} addAction={vi.fn()} deleteAction={vi.fn()} />);
    const casa1 = screen.getByRole("listitem", { name: "Casa 1" });
    expect(casa1).toHaveTextContent("Ana Pérez");
    expect(casa1).toHaveTextContent("BBCC-12");
    expect(screen.getByRole("listitem", { name: "Casa 2" })).toHaveTextContent("Sin residentes");
  });

  it("filtra por patente", async () => {
    render(<PlateDirectory items={items} addAction={vi.fn()} deleteAction={vi.fn()} />);
    await userEvent.type(screen.getByRole("searchbox"), "bbcc");
    expect(screen.getByRole("listitem", { name: "Casa 1" })).toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: "Casa 2" })).not.toBeInTheDocument();
    expect(screen.getByText("1 de 2 viviendas")).toBeInTheDocument();
  });
});
