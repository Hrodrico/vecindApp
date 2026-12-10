import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LikeButton } from "./LikeButton";

const like = async () => {};

describe("LikeButton", () => {
  it("en el detalle dice cuántos me gusta, con el mismo formato que los comentarios", () => {
    render(<LikeButton postId="p1" count={3} liked={false} action={like} />);
    expect(screen.getByRole("button", { name: "Me gusta (3)" })).toHaveTextContent("3 me gusta");
  });

  it("en la tarjeta muestra solo el número", () => {
    render(<LikeButton postId="p1" count={3} liked action={like} compact />);
    const button = screen.getByRole("button", { name: "Me gusta (3)" });
    expect(button).toHaveTextContent(/^3$/);
    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it("sin acción (cuenta bloqueada) solo muestra el número, sin botón", () => {
    render(<LikeButton postId="p1" count={1} liked={false} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("1 me gusta")).toBeInTheDocument();
  });
});
