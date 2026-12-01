import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pagination } from "@/components/ui/Pagination";
import { WallPostTile, type WallPostTileItem } from "./WallPostTile";

const item: WallPostTileItem = {
  id: "p1",
  href: "/muro/p1",
  title: "Así quedó la conserjería",
  excerpt: "La conserjería ya está con adornos navideños y luces en la…",
  truncated: true,
  tagLabel: "Navidad",
  dateLabel: "Hoy, 10:15",
  cover: { src: "/muro/fotos/f1", alt: "Foto de Así quedó la conserjería", unoptimized: true },
  photoCount: 3,
  likeCount: 2,
  commentCount: 5,
};

describe("WallPostTile", () => {
  it("resume la publicación y enlaza a la completa", () => {
    render(<WallPostTile item={item} />);
    expect(screen.getByRole("link", { name: "Así quedó la conserjería" })).toHaveAttribute("href", "/muro/p1");
    expect(screen.getByAltText("Foto de Así quedó la conserjería")).toBeInTheDocument();
    expect(screen.getByText("Navidad")).toBeInTheDocument();
    expect(screen.getByText("3 fotos")).toBeInTheDocument();
    expect(screen.getByLabelText("2 me gusta")).toBeInTheDocument();
    expect(screen.getByLabelText("5 comentarios")).toBeInTheDocument();
    expect(screen.getByText(/La conserjería ya está con adornos/)).toBeInTheDocument();
    expect(screen.getByText("Ver más")).toBeInTheDocument();
    // * No muestra quién publicó: eso está en la publicación completa.
    expect(screen.queryByText("Eva Demo")).not.toBeInTheDocument();
  });

  it("sin texto cortado no ofrece Ver más", () => {
    render(<WallPostTile item={{ ...item, excerpt: "Corto", truncated: false }} />);
    expect(screen.queryByText("Ver más")).not.toBeInTheDocument();
  });

  it("sin fotos muestra el título sobre los colores del tema", () => {
    render(<WallPostTile item={{ ...item, cover: undefined, photoCount: 0 }} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByText(/fotos/)).not.toBeInTheDocument();
  });
});

describe("Pagination", () => {
  const hrefFor = (n: number) => `/muro?pagina=${n}`;

  it("no se muestra con una sola página", () => {
    const { container } = render(<Pagination page={1} pageCount={1} hrefFor={hrefFor} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("marca la página actual y enlaza a la anterior y la siguiente", () => {
    render(<Pagination page={2} pageCount={3} hrefFor={hrefFor} />);
    expect(screen.getByRole("link", { name: "Página 2" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Página anterior" })).toHaveAttribute("href", "/muro?pagina=1");
    expect(screen.getByRole("link", { name: "Página siguiente" })).toHaveAttribute("href", "/muro?pagina=3");
  });

  it("en la última página no ofrece la siguiente", () => {
    render(<Pagination page={3} pageCount={3} hrefFor={hrefFor} />);
    expect(screen.queryByRole("link", { name: "Página siguiente" })).not.toBeInTheDocument();
  });
});
