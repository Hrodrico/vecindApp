import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FavoriteTile } from "./FavoriteTile";

describe("FavoriteTile", () => {
  it("es un enlace al gráfico con el área, el indicador y su número", () => {
    render(
      <FavoriteTile
        href="/indicadores#solicitudes--reportadas"
        area="Solicitudes de mantención"
        title="Reportadas por mes"
        value="7"
        detail="noviembre: 9"
        bars={[3, null, 9, 7]}
      />,
    );
    const link = screen.getByRole("link", { name: /Reportadas por mes/ });
    expect(link).toHaveAttribute("href", "/indicadores#solicitudes--reportadas");
    expect(link).toHaveTextContent("Solicitudes de mantención");
    expect(link).toHaveTextContent("7");
    expect(link).toHaveTextContent("noviembre: 9");
    expect(link.querySelectorAll("rect")).toHaveLength(4);
  });
});
