import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./EmptyState";
import { WallIcon } from "./icons";

describe("EmptyState", () => {
  it("muestra el título, el detalle y la acción, con el ícono decorativo", () => {
    const { container } = render(
      <EmptyState
        icon={<WallIcon />}
        title="Aún no hay publicaciones"
        description="Aquí aparecerán las noticias."
        action={<button type="button">Publicar</button>}
      />,
    );
    expect(screen.getByText("Aún no hay publicaciones")).toBeInTheDocument();
    expect(screen.getByText("Aquí aparecerán las noticias.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publicar" })).toBeInTheDocument();
    expect(container.querySelector("[data-empty-state] > span")).toHaveAttribute("aria-hidden");
  });
});
