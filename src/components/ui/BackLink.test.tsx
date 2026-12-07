import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BackLink } from "./BackLink";

describe("BackLink", () => {
  it("enlaza al destino con el texto Volver a", () => {
    render(<BackLink href="/administracion" to="Administración" />);
    expect(screen.getByRole("link", { name: "Volver a Administración" })).toHaveAttribute("href", "/administracion");
  });

  it("acepta una frase como destino", () => {
    render(<BackLink href="/muro/1" to="la publicación" />);
    expect(screen.getByRole("link", { name: "Volver a la publicación" })).toBeInTheDocument();
  });
});
