import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PetCensus } from "./PetCensus";

const items = [
  {
    id: "1",
    href: "/mascotas/1",
    name: "Rocco",
    summary: "Perro",
    unitLabel: "Casa 4",
    lost: false,
    searchText: "rocco perro casa 4",
    species: "dog" as const,
    exterior: false,
  },
  {
    id: "2",
    href: "/mascotas/2",
    name: "Michi",
    summary: "Gato",
    unitLabel: "Casa 6",
    lost: false,
    searchText: "michi gato casa 6",
    species: "cat" as const,
    exterior: true,
  },
];

describe("PetCensus", () => {
  it("filtra por lo que se escribe", async () => {
    render(<PetCensus items={items} />);
    expect(screen.getByText("2 en el censo")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox"), "gato");
    expect(screen.getByText("1 de 2")).toBeInTheDocument();
    expect(screen.queryByText("Rocco")).not.toBeInTheDocument();
    expect(screen.getByText("Michi")).toBeInTheDocument();
  });

  it("filtra por tipo, solo con los que hay", async () => {
    render(<PetCensus items={items} />);
    expect(screen.queryByRole("button", { name: "Otras" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Gatos" }));
    expect(screen.getByText("1 de 2")).toBeInTheDocument();
    expect(screen.getByText("Michi")).toBeInTheDocument();
    expect(screen.queryByText("Rocco")).not.toBeInTheDocument();
  });

  it("filtra por casas interiores o exteriores", async () => {
    render(<PetCensus items={items} />);
    await userEvent.click(screen.getByRole("button", { name: "Interiores" }));
    expect(screen.getByRole("button", { name: "Interiores" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Rocco")).toBeInTheDocument();
    expect(screen.queryByText("Michi")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Exteriores" }));
    expect(screen.getByText("Michi")).toBeInTheDocument();
    expect(screen.queryByText("Rocco")).not.toBeInTheDocument();
  });

  it("sin casas de los dos tipos, no muestra el filtro", () => {
    render(<PetCensus items={items.map((item) => ({ ...item, exterior: false }))} />);
    expect(screen.queryByRole("group", { name: "Filtrar por casas" })).not.toBeInTheDocument();
  });

  it("sin mascotas, lo dice", () => {
    render(<PetCensus items={[]} />);
    expect(screen.getByText("Aún no hay mascotas en el censo")).toBeInTheDocument();
  });

  it("muestra el censo de a 12 y una búsqueda nueva vuelve a la primera página", async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({
      ...items[0],
      id: String(i + 1),
      href: `/mascotas/${i + 1}`,
      name: `Mascota ${i + 1}`,
      searchText: `mascota ${i + 1} perro casa ${i + 1}`,
    }));
    render(<PetCensus items={many} />);
    const census = () => screen.getByRole("list", { name: "Censo de mascotas" });
    expect(census().children).toHaveLength(12);
    expect(screen.getByText("14 en el censo")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Página 2" }));
    expect(census().children).toHaveLength(2);
    expect(screen.getByText("Mascota 14")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("searchbox"), "perro");
    expect(census().children).toHaveLength(12);
    expect(screen.getByRole("button", { name: "Página 1" })).toHaveAttribute("aria-current", "page");
  });
});
