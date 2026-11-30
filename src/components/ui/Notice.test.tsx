import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Notice } from "./Notice";

describe("Notice", () => {
  it("expone el aviso como región nombrada por su título", () => {
    render(<Notice title="Devuelve la tarjeta">Al retirarte.</Notice>);
    const notice = screen.getByRole("complementary", { name: "Devuelve la tarjeta" });
    expect(notice).toHaveTextContent("Al retirarte.");
  });

  it("oculta el ícono a los lectores de pantalla", () => {
    render(
      <Notice title="Aviso" icon={<svg data-testid="icono" />}>
        Texto
      </Notice>,
    );
    expect(screen.getByTestId("icono").parentElement).toHaveAttribute("aria-hidden");
  });
});
