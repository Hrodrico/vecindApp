import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { PetCard, type PetCardItem } from "./PetCard";

const pet: PetCardItem = {
  id: "m1",
  href: "/mascotas/m1",
  name: "Rocco",
  summary: "Perro · Macho · 3 años",
  lost: false,
};

// * jsdom no implementa el modo modal de <dialog>.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

const withPhotos: PetCardItem = {
  ...pet,
  photo: { src: "/mascotas/fotos/f1/miniatura", alt: "Foto de Rocco" },
  photos: [
    { src: "/mascotas/fotos/f1", alt: "Foto 1 de 2: Rocco", unoptimized: true },
    { src: "/mascotas/fotos/f2", alt: "Foto 2 de 2: Rocco", unoptimized: true },
  ],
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

  it("al tocar la foto la agranda sin abrir la ficha, y se cierra", () => {
    render(<PetCard pet={withPhotos} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver la foto de Rocco" }));
    const dialog = screen.getByRole("dialog", { name: "Fotos de Rocco: imagen 1 de 2" });
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByRole("img", { name: "Foto 1 de 2: Rocco" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(dialog).not.toHaveAttribute("open");
    expect(screen.getByRole("link", { name: /Rocco/ })).toHaveAttribute("href", "/mascotas/m1");
  });

  it("sin foto no ofrece agrandarla", () => {
    render(<PetCard pet={pet} />);
    expect(screen.queryByRole("button", { name: /Ver la foto/ })).not.toBeInTheDocument();
  });
});
