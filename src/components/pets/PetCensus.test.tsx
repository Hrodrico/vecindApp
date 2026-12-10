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
  },
  {
    id: "2",
    href: "/mascotas/2",
    name: "Michi",
    summary: "Gato",
    unitLabel: "Casa 6",
    lost: false,
    searchText: "michi gato casa 6",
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

  it("sin mascotas, lo dice", () => {
    render(<PetCensus items={[]} />);
    expect(screen.getByText("Aún no hay mascotas en el censo")).toBeInTheDocument();
  });
});
