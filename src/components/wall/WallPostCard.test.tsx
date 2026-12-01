import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WallPostCard, type WallPostItem } from "./WallPostCard";

const post: WallPostItem = {
  id: "p1",
  title: "Así quedó la conserjería",
  body: "Ya está con adornos navideños.",
  tagLabel: "Navidad",
  author: { name: "Eva Demo", unitLabel: "Casa 3", roleLabel: "Encargado de eventos", dateLabel: "Hoy, 10:15" },
  photos: [{ src: "/muro/fotos/f1", alt: "Foto 1 de 1: Así quedó la conserjería", unoptimized: true }],
  likeCount: 2,
  likedByMe: false,
  comments: [
    { id: "c1", author: { name: "Ana Demo", unitLabel: "Casa 1", roleLabel: "Vecino", dateLabel: "Hoy, 11:00" }, body: "¡Qué lindo!", canDelete: true },
    { id: "c2", author: { name: "Conserjería Demo", roleLabel: "Conserjería", dateLabel: "Hoy, 11:05" }, body: "Gracias", canDelete: false },
  ],
  canDelete: false,
};

const actions = {
  commentMaxLength: 1000,
  likeAction: vi.fn(async () => {}),
  commentAction: vi.fn(async () => ({ status: "idle" as const })),
  deleteCommentAction: vi.fn(async () => {}),
  deletePostAction: vi.fn(async () => {}),
};

describe("WallPostCard", () => {
  it("muestra autor con su casa y el chip de su perfil, etiqueta, texto y fotos", () => {
    render(<WallPostCard post={post} {...actions} />);
    const article = screen.getByRole("article", { name: "Así quedó la conserjería" });
    expect(within(article).getByText("Eva Demo")).toBeInTheDocument();
    expect(within(article).getByText("Casa 3")).toBeInTheDocument();
    expect(within(article).getByText("Encargado de eventos")).toBeInTheDocument();
    expect(within(article).getByText("Navidad")).toBeInTheDocument();
    expect(within(article).getAllByAltText("Foto 1 de 1: Así quedó la conserjería").length).toBeGreaterThan(0);
  });

  it("muestra los comentarios con su perfil y deja borrar solo los permitidos", () => {
    render(<WallPostCard post={post} {...actions} />);
    const comments = screen.getByRole("list", { name: "Comentarios" });
    expect(within(comments).getByText("Conserjería")).toBeInTheDocument();
    expect(within(comments).getByRole("button", { name: "Borrar el comentario de Ana Demo" })).toBeInTheDocument();
    expect(within(comments).queryByRole("button", { name: "Borrar el comentario de Conserjería Demo" })).not.toBeInTheDocument();
    expect(screen.queryByText("Borrar…")).not.toBeInTheDocument();
  });

  it("quien puede borrar la publicación ve la confirmación", () => {
    render(<WallPostCard post={{ ...post, canDelete: true }} {...actions} />);
    expect(screen.getByLabelText('Borrar la publicación "Así quedó la conserjería"')).toBeInTheDocument();
    expect(screen.getByText(/No se puede deshacer/)).toBeInTheDocument();
  });

  it("el me gusta cambia al tocarlo, antes de que responda el servidor", async () => {
    render(<WallPostCard post={post} {...actions} likeAction={() => new Promise(() => {})} />);
    const like = screen.getByRole("button", { name: "Me gusta (2)" });
    expect(like).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(like);
    await waitFor(() => expect(screen.getByRole("button", { name: "Me gusta (3)" })).toHaveAttribute("aria-pressed", "true"));
  });
});
