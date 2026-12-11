import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PetCard, type PetCardItem } from "./PetCard";

const pet: PetCardItem = {
  id: "m1",
  href: "/mascotas/m1",
  name: "Rocco",
  summary: "Perro · Macho · 3 años",
  lost: false,
};

describe("PetCard", () => {
  it("enlaza a la ficha con el nombre y el resumen", () => {
    render(<PetCard pet={pet} />);
    const link = screen.getByRole("link", { name: /Rocco/ });
    expect(link).toHaveAttribute("href", "/mascotas/m1");
    expect(link).toHaveTextContent("Perro · Macho · 3 años");
    expect(screen.queryByText("Perdida")).not.toBeInTheDocument();
  });

  it("marca la perdida y muestra la vivienda en el censo", () => {
    render(<PetCard pet={{ ...pet, lost: true, unitLabel: "Casa 4" }} />);
    expect(screen.getByText("Perdida")).toBeInTheDocument();
    expect(screen.getByText("Casa 4")).toBeInTheDocument();
  });

  it("en el censo marca las casas exteriores (dan a la calle)", () => {
    const { rerender } = render(<PetCard pet={{ ...pet, unitLabel: "Casa 16", exterior: true }} />);
    expect(screen.getByText("Exterior")).toBeInTheDocument();
    rerender(<PetCard pet={{ ...pet, unitLabel: "Casa 16", exterior: false }} />);
    expect(screen.queryByText("Exterior")).not.toBeInTheDocument();
  });

  it("muestra la foto con su texto alternativo", () => {
    render(<PetCard pet={{ ...pet, photo: { src: "/mascotas/fotos/f1/miniatura", alt: "Foto de Rocco" } }} />);
    expect(screen.getByRole("img", { name: "Foto de Rocco" })).toBeInTheDocument();
  });
});
