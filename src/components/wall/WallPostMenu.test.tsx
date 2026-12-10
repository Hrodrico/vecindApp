import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { WallRules } from "@/types/site";
import { WallPostMenu } from "./WallPostMenu";

const rules: WallRules = {
  maxPhotosPerPost: 2,
  maxPhotoDimension: 1600,
  maxPhotoBytes: 500_000,
  photoQuality: 0.8,
  thumbDimension: 480,
  thumbMaxBytes: 60_000,
  postsPerPage: 6,
  excerptLength: 160,
};

const base = {
  postId: "p1",
  postTitle: "Navidad",
  photos: [{ id: "f1", src: "/muro/fotos/f1", alt: "Foto 1 de 1: Navidad" }],
  canDelete: true,
  canManagePhotos: true,
  photoRules: rules,
  deletePostAction: vi.fn(async () => {}),
  deletePhotosAction: vi.fn(async () => ({ status: "success" as const, message: "Foto quitada." })),
  addPhotoAction: vi.fn(async () => ({ status: "success" as const, message: "" })),
  reorderPhotosAction: vi.fn(async () => ({ status: "success" as const, message: "Orden guardado." })),
};

const twoPhotos = [
  { id: "f1", src: "/muro/fotos/f1", alt: "Foto 1 de 2: Navidad" },
  { id: "f2", src: "/muro/fotos/f2", alt: "Foto 2 de 2: Navidad" },
];

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: 'Opciones de la publicación "Navidad"' }));

describe("WallPostMenu", () => {
  it("parte cerrado y al abrirlo muestra las opciones permitidas", () => {
    render(<WallPostMenu {...base} editHref="/muro/p1/editar" />);
    const button = screen.getByRole("button", { name: 'Opciones de la publicación "Navidad"' });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Editar" })).not.toBeInTheDocument();
    openMenu();
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Editar" })).toHaveAttribute("href", "/muro/p1/editar");
    for (const name of ["Agregar fotos", "Quitar fotos", "Borrar publicación"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    // * Con una sola foto no hay nada que ordenar.
    expect(screen.queryByRole("button", { name: "Ordenar fotos" })).not.toBeInTheDocument();
  });

  it("marca como destructivas las opciones que quitan o borran", () => {
    render(<WallPostMenu {...base} editHref="/muro/p1/editar" />);
    openMenu();
    expect(screen.getByRole("link", { name: "Editar" })).not.toHaveAttribute("data-destructive");
    expect(screen.getByRole("button", { name: "Quitar fotos" })).toHaveAttribute("data-destructive", "true");
    expect(screen.getByRole("button", { name: "Borrar publicación" })).toHaveAttribute("data-destructive", "true");
  });

  it("no se muestra si no hay nada que hacer", () => {
    render(<WallPostMenu {...base} canDelete={false} canManagePhotos={false} />);
    expect(screen.queryByRole("button", { name: /^Opciones/ })).not.toBeInTheDocument();
  });

  it("sin espacio para más fotos no ofrece agregarlas", () => {
    render(<WallPostMenu {...base} photos={twoPhotos} />);
    openMenu();
    expect(screen.queryByRole("button", { name: "Agregar fotos" })).not.toBeInTheDocument();
  });

  it("al elegir una opción se cierra el menú y abre su panel", () => {
    render(<WallPostMenu {...base} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Borrar publicación" }));
    expect(screen.queryByRole("button", { name: "Borrar publicación" })).not.toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "Borrar publicación" });
    expect(panel).toHaveFocus();
    expect(within(panel).getByText(/No se puede deshacer/)).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Sí, borrar" })).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("region", { name: "Borrar publicación" })).not.toBeInTheDocument();
  });

  it("quitar fotos permite marcar varias y quitarlas de una vez", () => {
    render(<WallPostMenu {...base} photos={twoPhotos} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Quitar fotos" }));
    const submit = screen.getByRole("button", { name: "Marca al menos una foto" });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Foto 1$/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Foto 2$/ }));
    expect(screen.getByRole("button", { name: "Quitar 2 fotos" })).toBeEnabled();
  });

  it("ordenar fotos las sube y baja; guardar se activa solo si cambió el orden", () => {
    render(<WallPostMenu {...base} photos={twoPhotos} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Ordenar fotos" }));
    const list = screen.getByRole("list", { name: "Orden de las fotos" });
    const alts = () =>
      within(list)
        .getAllByRole("img")
        .map((img) => img.getAttribute("alt"));
    expect(alts()).toEqual(["Foto 1 de 2: Navidad", "Foto 2 de 2: Navidad"]);
    expect(screen.getByRole("button", { name: "Guardar orden" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Subir la foto de la posición 1" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Subir la foto de la posición 2" }));
    expect(alts()).toEqual(["Foto 2 de 2: Navidad", "Foto 1 de 2: Navidad"]);
    expect(screen.getByRole("button", { name: "Guardar orden" })).toBeEnabled();
  });

  it("agregar fotos dice cuántas caben", () => {
    render(<WallPostMenu {...base} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Agregar fotos" }));
    const panel = screen.getByRole("region", { name: "Agregar fotos" });
    expect(within(panel).getByText(/Cabe 1 foto más/)).toBeInTheDocument();
    expect(within(panel).getByLabelText("Elegir fotos")).toBeInTheDocument();
  });

  it("se cierra con Esc", () => {
    render(<WallPostMenu {...base} />);
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: /^Opciones/ })).toHaveAttribute("aria-expanded", "false");
  });
});
