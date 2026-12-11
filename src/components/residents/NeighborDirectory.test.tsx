import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NeighborDirectory, type NeighborUnitItem } from "./NeighborDirectory";

const items: NeighborUnitItem[] = [
  {
    id: "u7",
    label: "Casa 7",
    href: "/administracion/vecinos/u7",
    rented: true,
    people: [{ id: "a", name: "Ana Pérez", relationLabel: "Arrendatario", contact: "ana@demo.invalid" }],
    plates: ["BBCC-12"],
    searchText: "casa 7 ana perez ana@demo.invalid bbcc12",
  },
  {
    id: "u8",
    label: "Casa 8",
    href: "/administracion/vecinos/u8",
    rented: false,
    exterior: true,
    people: [{ id: "b", name: "Beto Soto", relationLabel: "Propietario", roleLabel: "Comité" }],
    plates: [],
    searchText: "casa 8 beto soto",
  },
];

describe("NeighborDirectory", () => {
  it("muestra cada vivienda con sus personas, patentes y el chip de arrendada", () => {
    render(<NeighborDirectory items={items} />);
    const list = screen.getByRole("list", { name: "Viviendas" });
    expect(
      within(list)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(["Casa 7", "Casa 8"]);
    expect(within(list).getByText("Arrendada")).toBeInTheDocument();
    expect(within(list).getAllByText("Exterior")).toHaveLength(1);
    expect(screen.getByRole("list", { name: "Patentes de Casa 7" })).toHaveTextContent("BBCC-12");
    expect(screen.getByText("Comité")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Editar Casa 7" })).toHaveAttribute("href", "/administracion/vecinos/u7");
  });

  it("marca a la persona bloqueada y a la casa solo si todas sus personas lo están", () => {
    render(
      <NeighborDirectory
        items={[
          { ...items[0], people: [{ ...items[0].people[0], blocked: true }] },
          { ...items[1], blocked: true, people: [{ ...items[1].people[0], blocked: true }] },
        ]}
      />,
    );
    expect(within(screen.getByRole("list", { name: "Personas de Casa 7" })).getByText("Bloqueado")).toBeInTheDocument();
    expect(screen.queryAllByText("Bloqueada")).toHaveLength(1);
  });

  it("filtra las arrendadas y busca por patente con guion", () => {
    render(<NeighborDirectory items={items} />);
    fireEvent.click(screen.getByLabelText("Solo arrendadas (1)"));
    expect(screen.queryByText("Casa 8")).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Solo arrendadas (1)"));
    fireEvent.change(screen.getByLabelText("Buscar por casa, nombre, correo o patente"), {
      target: { value: "bbcc-12" },
    });
    expect(screen.getByText("Casa 7")).toBeInTheDocument();
    expect(screen.queryByText("Casa 8")).not.toBeInTheDocument();
    expect(screen.getByText("1 de 2 viviendas")).toBeInTheDocument();
  });
});
