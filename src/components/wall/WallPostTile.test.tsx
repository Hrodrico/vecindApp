import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
  likedByMe: false,
  commentCount: 5,
};

const like = async () => {};

describe("WallPostTile", () => {
  it("resume la publicación y enlaza a la completa", () => {
    render(<WallPostTile likeAction={like} item={item} />);
    expect(screen.getByRole("link", { name: "Así quedó la conserjería" })).toHaveAttribute("href", "/muro/p1");
    expect(screen.getByAltText("Foto de Así quedó la conserjería")).toBeInTheDocument();
    expect(screen.getByText("Navidad")).toBeInTheDocument();
    expect(screen.getByText("3 fotos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Me gusta (2)" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByLabelText("5 comentarios")).toBeInTheDocument();
    expect(screen.getByText(/La conserjería ya está con adornos/)).toBeInTheDocument();
    expect(screen.getByText("Ver más")).toBeInTheDocument();
    // * No muestra quién publicó: eso está en la publicación completa.
    expect(screen.queryByText("Eva Demo")).not.toBeInTheDocument();
  });

  it("sin texto cortado no ofrece Ver más", () => {
    render(<WallPostTile likeAction={like} item={{ ...item, excerpt: "Corto", truncated: false }} />);
    expect(screen.queryByText("Ver más")).not.toBeInTheDocument();
  });

  it("sin fotos muestra el ícono sobre los colores del tema, sin repetir el título ni la etiqueta", () => {
    render(<WallPostTile likeAction={like} item={{ ...item, cover: undefined, photoCount: 0 }} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getAllByText("Así quedó la conserjería")).toHaveLength(1);
    expect(screen.getAllByText("Navidad")).toHaveLength(1);
    expect(screen.queryByText(/fotos/)).not.toBeInTheDocument();
  });

  it("da me gusta desde la tarjeta, sin el enlace a la publicación", () => {
    render(<WallPostTile likeAction={like} item={{ ...item, likedByMe: true }} />);
    const button = screen.getByRole("button", { name: "Me gusta (2)" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button.closest("a")).toBeNull();
  });
});
